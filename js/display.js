// Большой экран: хранит игру, считает очки, решает, кто нажал первым.
const mem = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const RULES = {
  ru: ['В раунде до шести тем по пять вопросов. В первом раунде они стоят 100–500, во втором 200–1000, дальше ещё дороже.',
    'Игрок, у которого ход, называет тему и цену. Ведущий читает вопрос и включает кнопки. Отвечает тот, кто нажал первым.',
    'Верный ответ прибавляет цену вопроса и даёт ход. Неверный отнимает цену, и кнопки включаются снова для остальных.',
    'Кто нажал раньше, чем ведущий включил кнопки, ждёт полторы секунды.',
    'Кот в мешке: вопрос нужно отдать другому игроку. Цену выбирают: самая маленькая или самая большая в раунде.',
    'Вопрос-аукцион: игроки торгуются вслух, поставить можно не больше своего счёта. Отвечает победитель торгов.',
    'Вопрос от спонсора: отвечает только тот, кто его открыл. Цена удваивается, а за ошибку ничего не снимают.',
    'Следующий раунд начинает тот, у кого меньше всего очков.',
    'В финал проходят все, у кого счёт больше нуля. Они по очереди убирают темы, пока не останется одна, тайно делают ставки на телефонах и за минуту пишут ответ.'],
  en: ['A round has up to six topics with five questions each. They are worth 100–500 in round one, 200–1000 in round two, and more after that.',
    'The player whose turn it is names a topic and a value. The host reads the question and opens the buzzers. The first to buzz answers.',
    'A correct answer adds the value and wins the turn. A wrong one subtracts it, and the buzzers open again for the others.',
    'Buzzing before the host opens the buzzers locks you out for a second and a half.',
    'Pig in a poke: the question must be given to another player, for the lowest or the highest value in the round.',
    'Auction: players bid aloud, up to their own score. The highest bidder answers.',
    'Sponsor question: only the player who opened it answers. The value doubles and a mistake costs nothing.',
    'The player with the lowest score starts the next round.',
    'Everyone with a score above zero plays the final. They take turns removing topics until one is left, bet secretly on their phones and write an answer within a minute.'],
};

function startDisplay(demo) {
  const app = document.getElementById('app'), dlg = document.getElementById('dlg');
  document.body.className = 'tv';
  let room = mem.get('sv-room', null);
  if (!room?.host) mem.set('sv-room', room = { id: rnd(9), all: rnd(16), host: rnd(16) });
  let s = mem.get('sv-game', null) || Game.create();
  if (s.timer) Game.hold(s, Date.now());
  Game.hush(s);
  LANG = s.lang;
  let packs = mem.get('sv-packs', null);
  if (!packs?.length) packs = [Packs.demo()];
  let packId = mem.get('sv-pack', null), panel = mem.get('sv-panel', demo), sound = mem.get('sv-sound', true);
  if (window.EXTRA && mem.get('sv-extra', 0) < 2) { // готовый набор в пробной версии
    const p = { ...Packs.parse(window.EXTRA.text, window.EXTRA.name), id: 'extra' };
    packs = [p, ...packs.map(x => x.id === 'extra' ? { ...x, id: Packs.blank().id, name: x.name + ' (прежний)' } : x)]; packId = 'extra'; mem.set('sv-extra', 2); mem.set('sv-packs', packs);
  }
  const pack = () => packs.find(p => p.id === packId) || packs[0];
  const past = [], acks = [], done = new Set(), last = {}, on = {};
  let rush = [], rushTimer = null;

  // ——— сеть
  const base = location.href.split('#')[0];
  const links = { p: `${base}#p=${room.id}.${room.all}`, h: `${base}#h=${room.id}.${room.all}.${room.host}` };
  const net = demo ? { up: false, send() {} } : new Room(room.id, { all: room.all, host: room.host }, ['c', 'p'], (ch, m) => ch === 'c' ? fromHost(m) : fromPlayer(m), () => { cast(); draw(); });
  const cast = () => {
    net.send('s', Game.view(s, on, false));
    net.send('h', { ...Game.view(s, on, true), acks: acks.slice(-20), undo: past.length > 0 });
  };
  setInterval(() => {
    let ch = false;
    for (const p of s.players) { const o = Date.now() - (last[p.id] || 0) < 11000; if (o !== !!on[p.id]) { on[p.id] = o; ch = true; } }
    if (ch) { s.seq++; draw(); }
    cast();
  }, 2500);
  const changed = () => { s.seq++; mem.set('sv-game', s); cast(); draw(); };

  // ——— команды
  const snap = () => { const c = JSON.parse(JSON.stringify({ ...s, pack: null })); Game.hold(c, Date.now()); return { c, pack: s.pack }; };
  function command(c) {
    if (c.do === 'undo') {
      const u = past.pop();
      if (!u) return;
      const ids = new Set(u.c.players.map(p => p.id)), bid = Math.max(s.buzz?.id || 0, u.c.buzz?.id || 0) + 1;
      s = { ...u.c, pack: u.pack, seq: s.seq, step: s.step + 1, set: s.set, lang: s.lang, players: [...u.c.players, ...s.players.filter(p => !ids.has(p.id))] };
      if (s.buzz) s.buzz.id = bid;
      Game.hush(s);
      return changed();
    }
    if (c.do === 'start') c = { do: 'start', pack: pack() };
    if (c.do === 'first') {
      if (c.step !== s.step) return;
      clearRush();
      c = { do: 'buzz', order: [{ id: c.id, ms: Math.max(0, Date.now() - s.buzz.at), hand: 1 }] };
    }
    const before = snap(), was = s.phase;
    if (!Game.act(s, c, Date.now())) return;
    if (!['set', 'lang', 'fbet', 'join', 'media'].includes(c.do)) { past.push(before); if (past.length > 40) past.shift(); }
    if (c.do === 'open' || s.phase !== was) clearRush();
    if (c.do === 'right' || c.do === 'judge' && c.ok) beep([523, 659, 784], .11);
    if (c.do === 'wrong' || c.do === 'judge' && c.ok === false) beep([196, 147], .22);
    if (c.do === 'pick' && s.phase !== 'question') beep([392, 494, 587, 784], .09);
    changed();
  }
  function fromHost(m) {
    if (done.has(m.id)) return;
    done.add(m.id); acks.push(m.id);
    command(m.c || {}); cast();
  }
  function fromPlayer(m) {
    const id = m.id;
    if (m.do === 'ping') {
      if (m.pid) last[m.pid] = Date.now();
      return net.send('s', { pong: { id, t0: m.t0, ts: Date.now() } });
    }
    if (typeof id !== 'string' || id.length > 20) return;
    if (m.do === 'join') { const n = s.players.length; if (Game.act(s, { do: 'join', id, name: m.name }, Date.now())) { last[id] = Date.now(); on[id] = true; if (s.players.length > n) beep([660], .08); changed(); } return; }
    if (!s.players.some(p => p.id === id)) return;
    last[id] = Date.now();
    if (m.do === 'buzz') buzz(id, m.b, m.ts);
    if (m.do === 'fbet' && Game.act(s, { do: 'fbet', id, v: m.v }, Date.now())) changed();
    if (m.do === 'fans') { const old = s.fin?.ans[id]; if (old !== m.text && Game.act(s, { do: 'fans', id, text: m.text }, Date.now())) changed(); }
    if (m.do === 'gone') command({ do: 'gone', i: m.i, by: id, step: m.step });
  }

  // Первое нажатие открывает короткое окно: ждём сигналы, которые шли по сети дольше,
  // и сравниваем время самих нажатий, а не время доставки.
  function buzz(id, round, ts) {
    const b = s.buzz, now = Date.now();
    if (s.phase !== 'question' || !b.open || !s.timer?.end || b.id !== round || b.tried.includes(id) || rush.some(r => r.id === id)) return;
    const at = Math.min(now, Math.max(b.at, Number.isFinite(ts) ? ts : now));
    rush.push({ id, ms: at - b.at });
    if (!rushTimer) { beep([880], .16); rushTimer = setTimeout(() => {
      const order = rush.sort((x, y) => x.ms - y.ms).map(r => ({ id: r.id, ms: Math.round(r.ms) }));
      clearRush();
      if (Game.act(s, { do: 'buzz', order }, Date.now())) changed();
    }, demo ? 0 : 400); }
  }
  const clearRush = () => { clearTimeout(rushTimer); rushTimer = null; rush = []; };

  // ——— звук
  let ac;
  function beep(notes, len) {
    if (!sound) return;
    try {
      ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume();
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + i * len;
        o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.22, at); g.gain.exponentialRampToValueAtTime(.001, at + len * 1.6);
        o.connect(g).connect(ac.destination); o.start(at); o.stop(at + len * 1.7);
      });
    } catch { /* звук недоступен */ }
  }
  let rang = null;
  setInterval(() => {
    const tm = s.timer;
    if (tm?.end) {
      const ms = Game.left(tm, Date.now());
      if (!ms && rang !== tm.end) {
        if (tm.kind === 'think') { if (Date.now() - tm.end > 700 && !rushTimer) { rang = tm.end; beep([330, 247], .25); if (Game.act(s, { do: 'timeup' }, Date.now())) changed(); } }
        else { rang = tm.end; beep([330, 247], .25); if (tm.kind === 'fin') { Game.act(s, { do: 'fstop' }, Date.now()); changed(); } }
      }
    }
    tickTimers(tm, 0);
  }, 100);

  // ——— вид
  const qr = link => { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); };
  const qrs = demo ? {} : { p: qr(links.p), h: qr(links.h) };
  const size = x => { const n = String(x).length; return n < 45 ? 'xl' : n < 110 ? 'l' : n < 200 ? 'm' : 's'; };
  const lectern = v => `<ul class="desk">${v.players.map(p => {
    const b = v.buzz, o = b?.order.find(x => x.id === p.id), hot = v.phase === 'question' && (b?.who || v.cur.solo) === p.id;
    return `<li class="${hot ? 'hot' : ''} ${v.phase === 'question' && b?.tried.includes(p.id) ? 'out' : ''} ${v.phase === 'board' && v.chooser === p.id ? 'turn' : ''}"><b>${esc(p.name)}</b><span class="${p.score < 0 ? 'neg' : ''}">${num(p.score)}</span>${v.phase === 'question' && b?.who && o ? `<em>${o.hand ? '' : (o.ms / 1000).toFixed(2).replace('.', LANG === 'ru' ? ',' : '.') + (LANG === 'ru' ? ' с' : ' s')}</em>` : ''}</li>`;
  }).join('')}</ul>`;
  function stage(v) {
    const c = v.cur, f = v.fin, ph = v.phase;
    const card = (top, main, foot = '', cls = '') => `<section class="card ${cls}">${top ? `<p class="top">${top}</p>` : ''}<div class="main">${main}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</section>`;
    if (ph === 'intro') return card(`${t('round')} ${v.round + 1} ${t('of')} ${v.rounds}`, `<ol class="topics">${v.board.map(x => `<li>${esc(x.n)}</li>`).join('')}</ol>`, `${t('begins')}: ${esc(nameOf(v, v.chooser))}`);
    if (ph === 'board') return `<section class="board" style="--rows:${v.board.length}">${v.board.map(x => `<h2>${esc(x.n)}</h2>${x.c.map(p => p ? `<b>${p}</b>` : '<b class="gone"></b>').join('')}`).join('')}</section>`;
    if (ph === 'cat') return card(`${esc(c.topic)}`, `${CAT}<h1>${t('cat')}</h1>`, t('catHint'), 'special');
    if (ph === 'bet') return card(`${esc(c.topic)}, ${num(c.price)}`, `<h1>${t('bet')}</h1>`, t('betHint'), 'special');
    if (ph === 'free') return card(`${esc(c.topic)}, ${num(c.price)}`, `<h1>${t('free')}</h1><p class="was">${t('freeHint')}</p>`, `${t('answers')}: ${esc(nameOf(v, c.solo))}`, 'special');
    if (ph === 'question') {
      const b = v.buzz;
      return card(`${esc(c.topic)}, ${num(c.price)}`, c.m ? `${c.q ? `<p class="q cap">${esc(c.q)}</p>` : ''}<div id="slot"></div>` : `<p class="q ${size(c.q)}">${esc(c.q)}</p>`,
        `<p class="${b.who ? 'who' : ''}">${b.who ? `${t('answers')}: ${esc(nameOf(v, b.who))}` : b.open ? t('press') : b.up ? t('timeup') : c.solo ? `${t('answers')}: ${esc(nameOf(v, c.solo))}` : t('ready')}</p>${v.timer ? clock(v) : ''}`, (b.open ? 'live' : b.who ? 'taken' : '') + (c.m ? ' with-media' : ''));
    }
    if (ph === 'answer') return card(t('answer'), `<p class="q a ${size(c.a)}">${esc(c.a)}</p><p class="was">${esc(c.q)}</p>`, c.won ? `${esc(nameOf(v, c.won))} +${num(c.price)}` : t('nobodyKnew'));
    if (ph === 'ftopics') return card(t('final'), `<ol class="topics">${f.topics.map((x, i) => `<li class="${f.gone.includes(i) ? 'gone' : ''}">${esc(x)}</li>`).join('')}</ol>`, `${t('removes')}: ${esc(nameOf(v, f.turn))}`);
    if (ph === 'fbets') return card(t('finTopic'), `<h1>${esc(f.topics[f.topic])}</h1><p class="ticks">${f.order.map(i => `<span class="${f.has.includes(i) ? 'ok' : ''}">${esc(nameOf(v, i))}</span>`).join('')}</p>`, t('bets'));
    if (ph === 'fq') return card(`${t('final')}: ${esc(f.topics[f.topic])}`, `<p class="q ${size(f.q)}">${esc(f.q)}</p>`, v.timer ? `<p>${t('writes')}</p>${clock(v)}` : t('ready'), v.timer ? 'live' : '');
    if (ph === 'fjudge') { const x = f.show; return card(esc(nameOf(v, x.id)), `<p class="q ${size(x.text)}">${esc(x.text || silent(v, x.id))}</p>`, x.bet === null ? t('verdict') : `${t('stake')}: ${x.ok ? '+' : '−'}${num(x.bet)}`, x.bet === null ? '' : x.ok ? 'good' : 'bad'); }
    if (ph === 'fdone') return card(t('answer'), `<p class="q a ${size(f.a)}">${esc(f.a)}</p><p class="was">${esc(f.q)}</p>`);
    if (ph === 'over') { const r = [...v.players].sort((a, b) => b.score - a.score), win = r.filter(p => p.score === r[0]?.score);
      return card(t('over'), `<h1>${win.map(p => esc(p.name)).join(', ')}</h1><ol class="rank">${r.map(p => `<li class="${win.includes(p) ? 'win' : ''}"><b>${esc(p.name)}</b><span>${num(p.score)}</span></li>`).join('')}</ol>`, '', 'special'); }
    return '';
  }
  const CAT = `<svg class="catbag" viewBox="0 0 200 170" aria-hidden="true"><path d="M52 78 46 28l28 20q26-9 52 0l28-20-6 50z" fill="#14122e"/><path d="M57 45l3 18 12-9zM143 45l-3 18-12-9z" fill="#e88ba0"/><circle cx="82" cy="70" r="9" fill="#ffd84a"/><circle cx="118" cy="70" r="9" fill="#ffd84a"/><path d="M82 63v14M118 63v14" stroke="#14122e" stroke-width="4"/><path d="M30 92q70-24 140 0l14 52q4 22-20 22H36q-24 0-20-22z" fill="#c98d4b"/><path d="M100 84q40 0 70 8l14 52q4 22-20 22h-44q24-40-20-82z" fill="#a86f34"/><path d="M28 90q72-22 144 0" fill="none" stroke="#f2d9a8" stroke-width="9" stroke-linecap="round" stroke-dasharray="14 9"/></svg>`;

  const lobby = v => `<section class="lobby"><div class="logo"><h1>${t('title')}</h1><p>${t('full12')}</p></div>
    ${demo ? `<p class="note">${t('demo')}</p>` : `<div class="scan"><div class="qr">${qrs.p}</div><p><b>${t('join')}</b><br>${t('join2')}</p><p class="net ${net.up ? 'on' : ''}">${net.up ? t('net1') : t('net0')}</p></div>`}
    <div class="crew"><h2>${t('players')}</h2>${v.players.length ? `<ul>${v.players.map((p, i) => `<li><i class="${p.on ? 'on' : ''}"></i>${esc(p.name)}<small>${i < 9 ? i + 1 : ''}</small><button data-u="kick" data-id="${esc(p.id)}" aria-label="${t('kick')}: ${esc(p.name)}">×</button></li>`).join('')}</ul>` : `<p>${t('nobody')}</p>`}
      <form id="addf"><input id="addn" maxlength="24" autocomplete="off" placeholder="${t('addp')}" aria-label="${t('addp')}"><button>${t('add')}</button></form></div>
    <div class="launch"><label for="pk">${t('pack')}</label><select id="pk">${packs.map(p => `<option value="${esc(p.id)}" ${p === pack() ? 'selected' : ''}>${esc(p.name || '…')} (${Packs.count(p)})</option>`).join('')}</select>
      <button data-u="edit">${t('edit')}</button><button class="gold" data-u="start" ${v.players.length ? '' : 'disabled'}>${t('start')}</button></div></section>`;
  const bar = () => `<nav>${demo ? '' : `<button data-u="remote">${t('remote')}</button>`}<button data-u="panel" aria-pressed="${panel}">${t('panel')}</button><button data-u="settings">${t('settings')}</button><button data-u="rules">${t('rules')}</button><button data-u="sound" aria-pressed="${sound}">${t('sound')}</button><button data-u="full">${t('full')}</button></nav>`;

  app.innerHTML = '<main id="stage"></main><aside id="panel"></aside><div id="bar"></div><div id="media"></div>';
  const [stageEl, panelEl, barEl, mediaEl] = app.children;
  const player = new Media.Player(mediaEl, { end: () => command({ do: 'media', op: 'end' }) });
  addEventListener('pointerdown', () => player.tap());
  const place = () => { // проигрыватель держим ровно над местом, оставленным для него в карточке
    const b = stageEl.querySelector('#slot')?.getBoundingClientRect();
    mediaEl.hidden = !b;
    if (b) Object.assign(mediaEl.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' });
  };
  const spot = new ResizeObserver(place); spot.observe(stageEl);
  stageEl.addEventListener('animationend', place);
  function showMedia() {
    const c = s.phase === 'question' && s.cur;
    if (!c?.play) { if (player.key) player.clear(); return place(); }
    player.load(s.pack.rounds[c.r].topics[c.t].qs[c.q].m, `${s.ep}.${c.r}.${c.t}.${c.q}`);
    player.set(c.play.on, c.play.n); place();
  }
  function draw() {
    document.title = t('title'); document.documentElement.lang = LANG;
    const v = Game.view(s, on, true), ph = s.phase;
    paint(stageEl, ph === 'lobby' ? lobby(v) : stage(v) + (ph === 'over' ? '' : lectern(v)));
    const show = panel && ph !== 'lobby';
    document.body.classList.toggle('with-panel', show);
    if (paint(panelEl, show ? hostHtml({ ...v, undo: past.length > 0 }, true) : '') || show) syncScores(panelEl, v);
    paint(barEl, bar()); showMedia();
    tickTimers(s.timer, 0);
  }
  hostClicks(panelEl, command);

  const settings = () => `<h2>${t('settings')}</h2><label for="slang">${t('lang')}</label><select id="slang"><option value="ru" ${LANG === 'ru' ? 'selected' : ''}>Русский</option><option value="en" ${LANG === 'en' ? 'selected' : ''}>English</option></select>
    ${['think', 'ans', 'fin'].map(k => `<label for="s-${k}">${t(k)}</label><input id="s-${k}" type="number" min="5" max="300" value="${s.set[k]}">`).join('')}
    ${['early', 'auto'].map(k => `<label class="check"><input id="s-${k}" type="checkbox" ${s.set[k] ? 'checked' : ''}> ${t(k)}</label>`).join('')}`;
  const modal = html => { dlg.innerHTML = `<div class="sheet">${html}<button class="gold" data-u="close">${t('close')}</button></div>`; if (!dlg.open) dlg.showModal(); };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-u]');
    if (!b) return;
    const u = b.dataset.u;
    if (u === 'start') command({ do: 'start' });
    if (u === 'kick') command({ do: 'kick', id: b.dataset.id });
    if (u === 'edit') { app.hidden = true; startEditor(packs, pack().id, (list, id) => { packs = list; packId = id; mem.set('sv-pack', id); app.hidden = false; Media.sweep(Media.ids([...packs, s.pack])); draw(); }, demo); }
    if (u === 'remote') modal(`<h2>${t('remote')}</h2><div class="qr">${qrs.h}</div><p>${t('hostScan')}</p><button data-u="copy">${t('copy')}</button>`);
    if (u === 'copy') navigator.clipboard?.writeText(links.h).then(() => b.textContent = t('copied'), () => {});
    if (u === 'panel') { panel = !panel; mem.set('sv-panel', panel); draw(); }
    if (u === 'settings') modal(settings());
    if (u === 'rules') modal(`<h2>${t('rules')}</h2><ul class="rules">${RULES[LANG].map(x => `<li>${x}</li>`).join('')}</ul>`);
    if (u === 'sound') { sound = !sound; mem.set('sv-sound', sound); beep([660], .1); draw(); }
    if (u === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.()?.catch(() => {}); }
    if (u === 'close') dlg.close();
  });
  document.addEventListener('change', e => {
    const i = e.target, k = i.id.slice(2);
    if (i.id === 'pk') { packId = i.value; mem.set('sv-pack', packId); }
    if (i.id === 'slang') { LANG = i.value; command({ do: 'lang', v: LANG }); modal(settings()); }
    if (['s-think', 's-ans', 's-fin'].includes(i.id)) { const n = Math.min(300, Math.max(5, Math.round(+i.value) || 60)); i.value = n; command({ do: 'set', v: { [k]: n } }); }
    if (['s-early', 's-auto'].includes(i.id)) command({ do: 'set', v: { [k]: i.checked } });
  });
  app.addEventListener('submit', e => { e.preventDefault(); const i = app.querySelector('#addn'), n = i.value.trim(); if (n) { i.value = ''; command({ do: 'join', id: 'p' + rnd(6), name: n }); app.querySelector('#addn').focus(); } });
  document.addEventListener('keydown', e => {
    if (e.repeat || app.hidden || dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    const p = s.players[+e.key - 1];
    if (p && e.key >= '1' && e.key <= '9' && s.buzz) buzz(p.id, s.buzz.id, null);
  });
  addEventListener('pointerdown', awake, { once: true });
  draw(); cast();
}
