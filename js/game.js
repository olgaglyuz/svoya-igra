// Правила игры. Чистая логика без экрана и сети: act(состояние, команда, время).
const Game = (() => {
  const price = (r, q) => (r + 1) * 100 * (q + 1);
  const create = lang => ({
    ep: Date.now(), seq: 0, step: 0, phase: 'lobby', lang: lang || 'ru', pack: null, round: 0,
    set: { think: 60, ans: 15, fin: 60, early: true, auto: true },
    players: [], chooser: null, used: {}, cur: null, buzz: null, timer: null, fin: null,
  });
  const P = (s, id) => s.players.find(p => p.id === id);
  const hasMedia = q => !!(q?.m?.kind && (q.m.id || q.m.url));
  const filled = q => !!(q && (q.q && q.q.trim() || hasMedia(q)));
  const cells = (s, r = s.round) => s.pack.rounds[r].topics.flatMap((t, ti) => t.qs.map((q, qi) => filled(q) && !s.used[`${r}.${ti}.${qi}`] ? [ti, qi] : null).filter(Boolean));
  const Q = s => s.pack.rounds[s.cur.r].topics[s.cur.t].qs[s.cur.q];
  const finals = s => (s.pack.final || []).filter(f => filled(f));
  const poorest = (s, list = s.players) => [...list].sort((a, b) => a.score - b.score)[0]?.id ?? null;

  // Таймер: идёт (end) или стоит на паузе (left).
  const run = (s, kind, sec, now) => s.timer = { kind, total: sec * 1000, end: now + sec * 1000 };
  const left = (t, now) => !t ? 0 : Math.max(0, t.end ? t.end - now : t.left);
  const hold = (s, now) => { if (s.timer?.end) s.timer = { kind: s.timer.kind, total: s.timer.total, left: left(s.timer, now) }; };

  const openBuzz = (s, now, ms) => {
    s.buzz.open = true; s.buzz.who = null; s.buzz.up = false; s.buzz.id++; s.buzz.at = now;
    s.timer = { kind: 'think', total: s.set.think * 1000, end: now + ms };
  };
  const hush = s => { if (s.cur?.play) s.cur.play.on = false; };
  const reveal = s => { hush(s); s.phase = 'answer'; s.timer = null; if (s.buzz) s.buzz.open = false; };
  const ask = s => { s.phase = 'question'; s.timer = null; s.buzz = { id: (s.buzz?.id || 0) + 1, open: false, who: null, tried: [], order: [], up: false, read: true }; if (hasMedia(Q(s))) s.cur.play = { on: false, n: 0 }; };

  const sprinkle = pack => { // спецвопросы, если автор набора их не расставил
    pack.rounds.forEach((r, ri) => {
      const all = r.topics.flatMap(t => t.qs.filter(filled));
      if (all.length < 8 || all.some(q => q.type)) return;
      const pool = r.topics.flatMap(t => t.qs.slice(1).filter(filled));
      for (const type of ri ? ['cat', 'bet', 'cat', 'bet'] : ['cat', 'bet']) {
        const i = Math.floor(Math.random() * pool.length);
        if (pool[i]) { pool[i].type = type; pool.splice(i, 1); }
      }
    });
  };

  const toFinal = s => {
    s.cur = s.buzz = s.timer = null;
    const list = s.players.filter(p => p.score > 0).sort((a, b) => a.score - b.score).map(p => p.id);
    if (!finals(s).length || !list.length) { s.phase = 'over'; return; }
    s.fin = { order: list, gone: [], turn: 0, topic: null, bets: {}, ans: {}, res: {}, i: 0 };
    s.phase = 'ftopics'; settle(s);
  };
  const settle = s => {
    const rest = finals(s).map((_, i) => i).filter(i => !s.fin.gone.includes(i));
    if (rest.length === 1) { s.fin.topic = rest[0]; s.phase = 'fbets'; }
  };
  const nextRound = s => {
    s.cur = s.buzz = s.timer = null;
    let r = s.round + 1;
    while (r < s.pack.rounds.length && !cells(s, r).length) r++;
    if (r >= s.pack.rounds.length) return toFinal(s);
    s.round = r; s.phase = 'intro'; s.chooser = poorest(s);
  };

  // Команды, которые имеют смысл только на том шаге, который видел ведущий.
  const FLOW = new Set(['go', 'pick', 'cat', 'free', 'bid', 'open', 'right', 'wrong', 'none', 'next', 'endRound', 'gone', 'fask', 'frun', 'fstop', 'judge', 'fend', 'pause']);

  function act(s, c, now) {
    if (FLOW.has(c.do) && c.step !== undefined && c.step !== s.step) return false;
    const f = s.fin;
    switch (c.do) {
      case 'join': {
        const name = String(c.name || '').trim().slice(0, 24);
        if (P(s, c.id)) return true;
        if (!name || s.players.length >= 12) return false;
        s.players.push({ id: c.id, name, score: 0 });
        if (s.phase !== 'lobby' && !s.chooser) s.chooser = c.id;
        return true;
      }
      case 'kick':
        s.players = s.players.filter(p => p.id !== c.id);
        if (s.chooser === c.id) s.chooser = poorest(s);
        if (s.buzz?.who === c.id && !s.cur?.solo) { s.buzz.who = null; openBuzz(s, now, Math.max(5000, s.buzz.left || 0)); }
        if (s.cur?.solo === c.id) reveal(s);
        if (f) {
          const at = f.order.indexOf(c.id);
          f.order = f.order.filter(i => i !== c.id);
          if (at >= 0 && at < f.i) f.i--;
          if (!f.order.length) s.phase = 'over';
          else { f.turn %= f.order.length; if (s.phase === 'fjudge' && f.i >= f.order.length) s.phase = 'fdone'; }
        }
        break;
      case 'name': if (!P(s, c.id) || !String(c.name).trim()) return false; P(s, c.id).name = String(c.name).trim().slice(0, 24); break;
      case 'score': if (!P(s, c.id) || !Number.isFinite(+c.v)) return false; P(s, c.id).score = Math.round(+c.v); break;
      case 'chooser': if (!P(s, c.id)) return false; s.chooser = c.id; break;
      case 'set': Object.assign(s.set, c.v); break;
      case 'lang': s.lang = c.v; break;
      case 'start': {
        if (s.phase !== 'lobby' || !s.players.length) return false;
        const pack = JSON.parse(JSON.stringify(c.pack));
        pack.rounds = pack.rounds.filter(r => r.topics.some(t => t.qs.some(filled)));
        if (!pack.rounds.length) return false;
        for (const r of pack.rounds) r.topics = r.topics.filter(t => t.qs.some(filled));
        if (s.set.auto) sprinkle(pack);
        s.pack = pack; s.used = {}; s.round = 0; s.fin = s.cur = s.buzz = s.timer = null;
        s.players.forEach(p => p.score = 0);
        s.chooser = s.players[Math.floor(Math.random() * s.players.length)].id;
        s.phase = 'intro';
        break;
      }
      case 'lobby': s.phase = 'lobby'; s.players.forEach(p => p.score = 0); s.pack = s.cur = s.buzz = s.timer = s.fin = null; s.used = {}; break;
      case 'go': if (s.phase !== 'intro') return false; s.phase = 'board'; break;
      case 'pick': {
        if (s.phase !== 'board' || !cells(s).some(([t, q]) => t === c.t && q === c.q)) return false;
        s.cur = { r: s.round, t: c.t, q: c.q, price: price(s.round, c.q), solo: null };
        s.cur.type = Q(s).type || '';
        if (s.cur.type === 'cat') s.phase = 'cat';
        else if (s.cur.type === 'bet') s.phase = 'bet';
        else if (s.cur.type === 'free' && P(s, s.chooser)) { s.cur.price *= 2; s.cur.solo = s.chooser; s.phase = 'free'; }
        else ask(s);
        break;
      }
      case 'cat':
        if (s.phase !== 'cat' || !P(s, c.id) || !(c.v > 0)) return false;
        s.cur.solo = c.id; s.cur.price = Math.round(c.v); ask(s); break;
      case 'free': if (s.phase !== 'free') return false; ask(s); break;
      case 'bid': {
        const p = P(s, c.id), v = Math.round(+c.v);
        if (s.phase !== 'bet' || !p || !(v >= s.cur.price) || v > Math.max(s.cur.price, p.score)) return false;
        s.cur.solo = c.id; s.cur.price = v; ask(s); break;
      }
      case 'open':
        if (s.phase !== 'question' || s.buzz.open || s.buzz.who) return false;
        s.buzz.read = false;
        if (s.cur.solo) { s.buzz.who = s.cur.solo; run(s, 'ans', s.set.think, now); }
        else openBuzz(s, now, s.timer?.left || s.set.think * 1000);
        break;
      case 'buzz': // c.order: [{id, ms}], первый отвечает
        if (s.phase !== 'question' || !s.buzz.open || !s.timer.end || !c.order.length || s.buzz.tried.includes(c.order[0].id)) return false;
        s.buzz.left = Math.max(0, left(s.timer, now) );
        s.buzz.open = false; s.buzz.order = c.order; s.buzz.who = c.order[0].id; hush(s);
        run(s, 'ans', s.set.ans, now); break;
      case 'right':
        if (s.phase !== 'question' || !P(s, s.buzz.who)) return false;
        P(s, s.buzz.who).score += s.cur.price; s.chooser = s.buzz.who; s.cur.won = s.buzz.who; reveal(s); break;
      case 'wrong':
        if (s.phase !== 'question' || !P(s, s.buzz.who)) return false;
        if (s.cur.type !== 'free') P(s, s.buzz.who).score -= s.cur.price; // от спонсора: без риска
        s.buzz.tried.push(s.buzz.who);
        if (s.cur.solo || s.players.every(p => s.buzz.tried.includes(p.id))) reveal(s);
        else openBuzz(s, now, Math.max(5000, s.buzz.left));
        break;
      case 'none': if (s.phase !== 'question' || s.buzz.who) return false; reveal(s); break;
      case 'media': { // op: play, pause, again, end
        const m = s.cur?.play;
        if (s.phase !== 'question' || !m) return false;
        if (c.op === 'again' || c.op === 'end') m.n++;
        m.on = c.op === 'play' || c.op === 'again';
        return true;
      }
      case 'timeup': if (!s.buzz?.open) return false; s.buzz.open = false; s.buzz.up = true; s.timer = { ...s.timer, end: 0, left: 0 }; break;
      case 'pause':
        if (!s.timer) return false;
        if (s.timer.end) hold(s, now);
        else {
          if (!s.timer.left) return false;
          s.timer = { kind: s.timer.kind, total: s.timer.total, end: now + s.timer.left };
          if (s.buzz?.open) { s.buzz.id++; s.buzz.at = now; }
        }
        break;
      case 'next':
        if (s.phase !== 'answer') return false;
        s.used[`${s.cur.r}.${s.cur.t}.${s.cur.q}`] = 1; s.cur = s.timer = null; s.phase = 'board';
        if (!cells(s).length) nextRound(s);
        break;
      case 'endRound': if (s.phase !== 'board' && s.phase !== 'intro') return false; nextRound(s); break;
      case 'gone':
        if (s.phase !== 'ftopics' || f.gone.includes(c.i) || !finals(s)[c.i]) return false;
        if (c.by && c.by !== f.order[f.turn]) return false;
        f.gone.push(c.i); f.turn = (f.turn + 1) % f.order.length; settle(s); break;
      case 'fbet': {
        const p = P(s, c.id), v = Math.round(+c.v);
        if (s.phase !== 'fbets' || !f.order.includes(c.id) || !(v >= 1) || v > p.score) return false;
        f.bets[c.id] = v; return true;
      }
      case 'fask': if (s.phase !== 'fbets') return false; f.order.forEach(i => f.bets[i] ??= 1); s.phase = 'fq'; break;
      case 'frun': if (s.phase !== 'fq' || s.timer) return false; run(s, 'fin', s.set.fin, now); break;
      case 'fans': // ответ шлётся по мере набора; пару секунд после гонга ещё ждём опоздавшие пакеты
        if (!f?.order.includes(c.id) || !(s.phase === 'fq' && s.timer || s.phase === 'fjudge' && now < f.shut)) return false;
        f.ans[c.id] = String(c.text).slice(0, 120); return true;
      case 'fstop': if (s.phase !== 'fq' || !s.timer) return false; s.timer = null; f.shut = now + 2000; s.phase = 'fjudge'; f.i = 0; break;
      case 'judge': {
        const id = f?.order[f.i];
        if (s.phase !== 'fjudge' || !id) return false;
        if (f.res[id] === undefined) { f.res[id] = !!c.ok; P(s, id).score += (c.ok ? 1 : -1) * f.bets[id]; }
        else if (++f.i >= f.order.length) s.phase = 'fdone';
        break;
      }
      case 'fend': if (s.phase !== 'fdone') return false; s.phase = 'over'; break;
      default: return false;
    }
    s.step++;
    return true;
  }

  // Что видят все: без ответов, без меток «кот» и «ставка», без чужих ставок в финале.
  function view(s, on, host) {
    const v = { ep: s.ep, seq: s.seq, step: s.step, phase: s.phase, lang: s.lang, set: s.set, chooser: s.chooser, round: s.round, timer: s.timer,
      players: s.players.map(p => ({ ...p, on: !!on[p.id] })) };
    if (s.buzz) v.buzz = s.buzz;
    if (s.pack) {
      const r = s.pack.rounds[s.round];
      v.rounds = s.pack.rounds.length; v.title = r.name || '';
      v.board = r.topics.map((t, ti) => ({ n: t.name, c: t.qs.map((q, qi) => filled(q) && !s.used[`${s.round}.${ti}.${qi}`] ? price(s.round, qi) : 0) }));
      v.top = price(s.round, 4); v.low = price(s.round, 0);
      if (host) v.types = r.topics.map(t => t.qs.map(q => q.type || ''));
    }
    if (s.cur) {
      const q = Q(s), topic = s.pack.rounds[s.cur.r].topics[s.cur.t].name;
      v.cur = { t: s.cur.t, i: s.cur.q, price: s.cur.price, type: s.cur.type, solo: s.cur.solo, won: s.cur.won, topic: s.cur.type === 'cat' && q.ct || topic };
      if (s.phase === 'question' || s.phase === 'answer' || host) v.cur.q = q.q;
      if (s.cur.play) v.cur.m = { kind: q.m.kind, ...s.cur.play };
      if (s.phase === 'answer' || host) v.cur.a = q.a;
    }
    if (s.fin) {
      const f = s.fin, list = finals(s), late = ['fjudge', 'fdone', 'over'].includes(s.phase);
      v.fin = { order: f.order, gone: f.gone, turn: f.order[f.turn], topics: list.map(x => x.topic), topic: f.topic, has: Object.keys(f.bets), wrote: Object.keys(f.ans).filter(i => f.ans[i]), res: f.res, i: f.i };
      if (f.topic !== null) {
        if (host || s.phase === 'fq' || late) v.fin.q = list[f.topic].q;
        if (host || s.phase === 'fdone' || s.phase === 'over') v.fin.a = list[f.topic].a;
      }
      const id = f.order[f.i];
      if (s.phase === 'fjudge') v.fin.show = { id, text: f.ans[id] || '', bet: f.res[id] === undefined ? null : f.bets[id], ok: f.res[id] };
      if (host) { v.fin.bets = f.bets; v.fin.ans = f.ans; }
    }
    return v;
  }
  return { create, act, view, left, hold, hush, price, filled };
})();
if (typeof module !== 'undefined') module.exports = Game;
