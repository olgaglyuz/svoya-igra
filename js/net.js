// Связь между экраном, пультом и телефонами: крошечный MQTT-клиент поверх WebSocket.
// Подключаемся сразу к нескольким бесплатным релеям: если один лежит, работает другой.
// Все сообщения шифруются (AES-GCM), ключ есть только в ссылке после #.
const RELAYS = /^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('relay')?.split(',')
  || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];

const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rnd = n => b64(crypto.getRandomValues(new Uint8Array(n)));

class Mqtt {
  constructor(url, topics, onMessage, onChange) {
    Object.assign(this, { url, topics, onMessage, onChange, up: false, wait: 1000 });
    this.open();
  }
  open() {
    clearTimeout(this.retry);
    this.buf = new Uint8Array(0);
    let ws;
    try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; }
    ws.binaryType = 'arraybuffer';
    this.seen = Date.now();
    ws.onopen = () => this.packet(0x10, [this.str('MQTT'), [4, 2, 0, 30], this.str('sv' + rnd(9))]);
    ws.onmessage = e => { if (ws === this.ws) { this.seen = Date.now(); this.feed(new Uint8Array(e.data)); } };
    ws.onclose = () => { if (ws === this.ws) this.drop(); };
    clearInterval(this.beat);
    this.beat = setInterval(() => {
      if (Date.now() - this.seen > 25000) { ws.onclose = null; ws.close(); return this.drop(); }
      if (this.up) this.packet(0xc0, []);
    }, 9000);
  }
  drop() {
    clearInterval(this.beat);
    if (this.up) { this.up = false; this.onChange(); }
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.open(), this.wait);
    this.wait = Math.min(this.wait * 1.7, 15000);
  }
  // Телефон проснулся: не ждём таймера, переподключаемся сразу.
  wake() { if (!this.ws || this.ws.readyState > 1) { this.wait = 1000; this.open(); } }
  str(s) { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  packet(type, parts) {
    if (this.ws?.readyState !== 1) return;
    let n = parts.reduce((a, p) => a + p.length, 0);
    const head = [type];
    do { let d = n % 128; n = Math.floor(n / 128); head.push(n ? d | 128 : d); } while (n);
    const all = [head, ...parts], out = new Uint8Array(all.reduce((a, p) => a + p.length, 0));
    let o = 0;
    for (const p of all) { out.set(p, o); o += p.length; }
    this.ws.send(out);
  }
  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length);
    b.set(this.buf); b.set(chunk, this.buf.length);
    let at = 0;
    while (at + 2 <= b.length) {
      let len = 0, mul = 1, i = at + 1, d;
      do { if (i >= b.length) { this.buf = b.slice(at); return; } d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
      if (i + len > b.length) break;
      this.handle(b[at], b.subarray(i, i + len));
      at = i + len;
    }
    this.buf = b.slice(at);
  }
  handle(h, p) {
    const type = h >> 4;
    if (type === 2 && p[1] === 0) this.packet(0x82, [[0, 1], ...this.topics.map(t => [...this.str(t), 0])]);
    if (type === 9) { this.up = true; this.wait = 1000; this.onChange(); }
    if (type === 3) {
      const n = p[0] << 8 | p[1];
      this.onMessage(new TextDecoder().decode(p.subarray(2, 2 + n)), p.slice(2 + n));
    }
  }
  publish(topic, data) { if (this.up) this.packet(0x30, [this.str(topic), data]); }
}

// Комната. Каналы: s = состояние для всех, h = состояние для ведущего, c = команды ведущего, p = от игроков.
class Room {
  constructor(id, keys, listen, onMessage, onChange) {
    this.id = id; this.keys = {}; this.seen = new Set();
    this.ready = Promise.all(Object.entries(keys).map(async ([k, v]) =>
      this.keys[k] = await crypto.subtle.importKey('raw', unb64(v), 'AES-GCM', false, ['encrypt', 'decrypt'])));
    const pre = 'svoyak/' + id + '/';
    this.links = RELAYS.map(u => new Mqtt(u, listen.map(c => pre + c), async (topic, data) => {
      await this.ready;
      const ch = topic.slice(pre.length);
      try {
        const nonce = b64(data.subarray(0, 12));
        if (this.seen.has(nonce)) return; // копия с другого релея
        const txt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12), additionalData: new TextEncoder().encode(ch) }, this.key(ch), data.subarray(12));
        if (this.seen.has(nonce)) return;
        this.seen.add(nonce);
        if (this.seen.size > 3000) this.seen = new Set([...this.seen].slice(-1000));
        onMessage(ch, JSON.parse(new TextDecoder().decode(txt)));
      } catch { /* чужое или повреждённое сообщение */ }
    }, onChange));
    const wake = () => { if (!document.hidden) this.links.forEach(l => l.wake()); };
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
  }
  key(ch) { return ch === 'h' || ch === 'c' ? this.keys.host : this.keys.all; }
  get up() { return this.links.some(l => l.up); }
  async send(ch, obj) {
    await this.ready;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(ch) }, this.key(ch), new TextEncoder().encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + ct.length);
    out.set(iv); out.set(ct, 12);
    this.links.forEach(l => l.publish('svoyak/' + this.id + '/' + ch, out));
  }
}
