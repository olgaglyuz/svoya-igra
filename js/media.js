// Песни, видео и картинки. Файлы лежат в IndexedDB этого браузера, ссылки хранятся как есть.
//   вопрос.m = { kind: 'audio' | 'video' | 'image', id?, name?, url?, from?, to? }
const Media = (() => {
  let base;
  const db = () => base ||= new Promise((ok, no) => {
    const r = indexedDB.open('svoyak', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { base = null; no(r.error); };
  });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const x = d.transaction('files', mode), r = fn(x.objectStore('files')); x.oncomplete = () => ok(r.result); x.onerror = x.onabort = () => no(x.error); }); };
  const put = async blob => { const id = 'f' + rnd(9); await tx('readwrite', s => s.put(blob, id)); navigator.storage?.persist?.().catch(() => {}); return id; };
  const get = id => tx('readonly', s => s.get(id));
  const sweep = async keep => { try { for (const k of await tx('readonly', s => s.getAllKeys())) if (!keep.has(k)) await tx('readwrite', s => s.delete(k)); } catch { /* уберём в другой раз */ } };

  const ytId = u => /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/.exec(u || '')?.[1];
  const has = m => !!(m && m.kind && (m.id || /^https?:\/\/\S+$/.test(m.url || '')));
  const sec = v => { const s = String(v ?? '').trim().replace(',', '.'); return /^(\d+:)?(\d+:)?\d+(\.\d+)?$/.test(s) ? s.split(':').reduce((a, x) => a * 60 + +x, 0) : null; };
  const kindOf = f => /^image\//.test(f.type) ? 'image' : /^video\//.test(f.type) ? 'video' : /^audio\//.test(f.type) ? 'audio' : null;

  let ytApi;
  const loadYt = () => ytApi ||= new Promise((ok, no) => {
    if (self.YT?.Player) return ok(self.YT);
    self.onYouTubeIframeAPIReady = () => ok(self.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytApi = null; no(Error('yt')); };
    document.head.append(s);
    setTimeout(() => no(Error('yt')), 12000);
  });
  const DISC = '<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="96" fill="#0a0d3a"/><circle cx="100" cy="100" r="78" fill="none" stroke="#2b368f" stroke-width="3"/><circle cx="100" cy="100" r="62" fill="none" stroke="#2b368f" stroke-width="3"/><path d="M100 4a96 96 0 0 1 68 28L134 66a48 48 0 0 0-34-14z" fill="#fff" opacity=".13"/><circle cx="100" cy="100" r="36" fill="#ffd23c"/><circle cx="100" cy="100" r="7" fill="#0a0d3a"/></svg>';
  const FILM = '<svg viewBox="0 0 200 200" aria-hidden="true"><rect x="14" y="66" width="172" height="112" rx="8" fill="#0a0d3a"/><path d="M14 66 180 26l6 24L20 90z" fill="#fff"/><path d="m44 59 22-6 14 22-22 5zm50-12 22-6 14 22-22 5zm50-12 22-6 14 22-22 5z" fill="#0a0d3a"/><path d="M84 98v50l42-25z" fill="#ffd23c"/></svg>';

  // Проигрыватель живёт поверх экрана и не пересоздаётся при перерисовке, иначе звук бы прерывался.
  class Player {
    constructor(el, on) { this.el = el; this.on = on; this.key = null; this.want = false; this.n = 0; }
    clear() {
      clearInterval(this.poll); clearTimeout(this.kick);
      try { this.yt?.destroy(); } catch { /* уже нет */ }
      this.tag?.pause?.();
      if (this.obj) URL.revokeObjectURL(this.obj);
      this.yt = this.tag = this.obj = null; this.ready = this.want = false; this.key = null; this.n = 0;
      this.el.className = ''; this.el.innerHTML = '';
    }
    async load(m, key) {
      if (this.key === key) return;
      this.clear(); this.key = key;
      if (!has(m)) return;
      this.m = m; this.from = sec(m.from) || 0; this.to = sec(m.to);
      this.el.className = 'has ' + m.kind;
      this.el.innerHTML = '<div class="box"></div>' + (m.kind === 'image' ? '' : `<div class="cover">${m.kind === 'audio' ? DISC : FILM}</div>`) + '<p class="msg" hidden></p>';
      const box = this.el.firstChild, yt = m.kind !== 'image' && !m.id && ytId(m.url);
      try {
        if (yt) {
          const YT = await loadYt();
          if (this.key !== key) return;
          this.el.classList.add('yt');
          box.innerHTML = '<div></div>';
          this.yt = new YT.Player(box.firstChild, {
            videoId: yt, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
            playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1, start: Math.floor(this.from), origin: location.origin },
            events: {
              onReady: () => { if (this.key === key) { this.ready = true; this.apply(); } },
              onStateChange: e => { if (this.key !== key) return; if (e.data === 1) this.playing(true); if (e.data === 2) this.playing(false); if (e.data === 0) this.end(); },
              onAutoplayBlocked: () => this.key === key && this.blocked(),
              onError: e => this.key === key && this.fail(e.data === 101 || e.data === 150 ? 'mNoEmbed' : 'mFail'),
            },
          });
        } else {
          let src = m.url;
          if (m.id) { const b = await get(m.id); if (this.key !== key) return; if (!b) return this.fail('mLost'); src = this.obj = URL.createObjectURL(b); }
          const tag = this.tag = document.createElement(m.kind === 'image' ? 'img' : m.kind);
          tag.onerror = () => this.key === key && this.fail('mFail');
          if (m.kind === 'image') { tag.alt = ''; tag.referrerPolicy = 'no-referrer'; this.tag = null; }
          else {
            tag.preload = 'auto'; tag.playsInline = true;
            tag.onloadedmetadata = () => { if (this.key !== key) return; tag.currentTime = this.from; this.ready = true; this.apply(); };
            tag.onplaying = () => this.playing(true); tag.onpause = () => this.playing(false); tag.onended = () => this.end();
          }
          tag.src = src; box.append(tag);
        }
        this.poll = setInterval(() => {
          if (!this.want || !this.to || this.to <= this.from) return;
          const at = this.tag ? this.tag.currentTime : this.yt?.getCurrentTime?.();
          if (at >= this.to) this.end();
        }, 80);
      } catch { if (this.key === key) this.fail('mFail'); }
    }
    // want: должно ли играть; n растёт, когда нужно начать сначала
    set(want, n) { if (n !== this.n) { this.n = n; this.rewind = true; } this.want = want; this.apply(); }
    apply() {
      if (!this.ready) return;
      if (this.rewind) { this.rewind = false; if (this.tag) this.tag.currentTime = this.from; else this.yt.seekTo(this.from, true); if (!this.want) (this.tag ? this.tag.pause() : this.yt.pauseVideo()); }
      if (this.want) {
        if (this.tag) { if (this.tag.paused) this.tag.play().catch(e => e.name === 'NotAllowedError' && this.blocked()); }
        else if (this.yt.getPlayerState() !== 1) this.yt.playVideo();
      } else if (this.tag) this.tag.pause(); else if (this.yt.getPlayerState() === 1) this.yt.pauseVideo();
    }
    playing(on) { this.el.classList.toggle('on', on); if (on) { this.el.classList.add('begun'); this.msg(''); } }
    end() { if (!this.want) return; this.want = false; if (this.tag) this.tag.pause(); else this.yt.pauseVideo(); this.on.end(); }
    msg(k) { const p = this.el.querySelector('.msg'); if (p) { p.hidden = !k; p.textContent = k ? t(k) : ''; } }
    blocked() { this.msg('mTap'); }
    fail(k) { this.msg(k); }
    tap() { if (this.want) this.apply(); }
  }

  // Набор одним файлом: заголовок, вопросы в JSON, дальше сами файлы подряд.
  const MAGIC = 'SVOYAK1\n';
  const media = p => p.rounds.flatMap(r => r.topics.flatMap(x => x.qs.map(q => q.m).filter(m => m?.id)));
  async function pack(p) {
    const files = [], blobs = [];
    for (const id of new Set(media(p).map(m => m.id))) { const b = await get(id).catch(() => null); if (b) { files.push({ id, type: b.type, size: b.size }); blobs.push(b); } }
    const head = new TextEncoder().encode(JSON.stringify({ pack: p, files }));
    return new Blob([MAGIC, String(head.length).padStart(12, '0'), head, ...blobs]);
  }
  async function unpack(file) {
    if (await file.slice(0, 8).text() !== MAGIC) return null;
    const n = +await file.slice(8, 20).text(), { pack: p, files } = JSON.parse(await file.slice(20, 20 + n).text()), map = {};
    let at = 20 + n;
    for (const f of files) { map[f.id] = await put(new Blob([await file.slice(at, at + f.size).arrayBuffer()], { type: f.type })); at += f.size; }
    media(p).forEach(m => m.id = map[m.id] || m.id);
    return p;
  }
  return { put, get, sweep, has, sec, ytId, kindOf, Player, pack, unpack, ids: list => new Set(list.filter(Boolean).flatMap(media).map(m => m.id)) };
})();
