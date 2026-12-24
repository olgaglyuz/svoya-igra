// Телефон игрока: вход, большая кнопка, ставка и ответ в финале.
function startPlayer(room, all) {
  const el = document.getElementById('app'), store = 'sv-player-' + room;
  document.body.className = 'phone playerphone';
  let me = null; try { me = localStorage.getItem(store); } catch { /* без памяти */ }
  const dev = rnd(6);
  let v = null, heard = 0, skew = null, best = 1e9, bestAt = 0, joining = null, lockTill = 0, sentFor = -1, bet = null, ansTimer = 0, myAns = '', epoch = 0;
  const net = new Room(room, { all }, ['s'], (ch, m) => {
    if (m.pong) {
      if (m.pong.id !== dev) return;
      const rtt = Date.now() - m.pong.t0;
      if (rtt < best || Date.now() - bestAt > 60000) { best = rtt; bestAt = Date.now(); skew = m.pong.ts - (m.pong.t0 + rtt / 2); }
      return;
    }
    if (v && (m.ep < v.ep || m.ep === v.ep && m.seq < v.seq)) return;
    const was = v; heard = Date.now(); v = m; LANG = v.lang;
    if (v.phase === 'lobby' || v.ep !== epoch) { epoch = v.ep; bet = null; myAns = ''; }
    if (joining && v.players.some(p => p.id === joining.id)) { me = joining.id; joining = null; try { localStorage.setItem(store, me); } catch { /* без памяти */ } }
    if (v.buzz?.who === me && was?.buzz?.who !== me) navigator.vibrate?.([80, 40, 80]);
    draw();
  }, () => draw());
  const ping = () => net.send('p', { do: 'ping', id: dev, pid: me, t0: Date.now() });
  setInterval(ping, 4000); [900, 1500, 2300].forEach(ms => setTimeout(ping, ms));
  setInterval(() => { if (joining) net.send('p', joining); }, 1200);

  const join = (id, name) => { joining = { do: 'join', id, name }; net.send('p', joining); draw(); awake(); setTimeout(ping, 200); };
  const live = () => v.phase === 'question' && !v.cur.solo && !v.buzz.who && !v.buzz.tried.includes(me);
  const press = () => {
    if (!v || !live() || Date.now() < lockTill || v.buzz.up) return;
    if (!v.buzz.open || !v.timer?.end) {
      if (v.set.early && v.buzz.read) { lockTill = Date.now() + 1500; navigator.vibrate?.(200); draw(); }
      return;
    }
    if (sentFor === v.buzz.id) return;
    const id = sentFor = v.buzz.id, m = { do: 'buzz', id: me, b: id, ts: skew === null ? null : Date.now() + skew };
    navigator.vibrate?.(40);
    let n = 0;
    const again = () => { if (n++ < 6 && v.buzz?.id === id && v.buzz.open) { net.send('p', m); setTimeout(again, 250); } };
    again(); draw();
  };
  el.addEventListener('pointerdown', e => { if (e.target.closest('.buzz')) { e.preventDefault(); press(); } });
  addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && document.activeElement?.closest?.('.buzz')) { e.preventDefault(); if (!e.repeat) press(); } });
  el.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.id === 'jf') { const n = el.querySelector('#nm').value.trim(); if (n) join('p' + rnd(6), n); }
    if (e.target.id === 'bf') {
      const i = el.querySelector('#bt'), x = Math.round(+i.value), max = v.players.find(p => p.id === me).score;
      if (x >= 1 && x <= max) { bet = x; draw(); sendBet(); } else { i.value = ''; i.focus(); }
    }
  });
  const sendBet = () => { if (bet && v?.phase === 'fbets' && !v.fin.has.includes(me)) { net.send('p', { do: 'fbet', id: me, v: bet }); setTimeout(sendBet, 1200); } };
  const sendAns = () => net.send('p', { do: 'fans', id: me, text: myAns });
  el.addEventListener('input', e => { if (e.target.id === 'an') { myAns = e.target.value; clearTimeout(ansTimer); ansTimer = setTimeout(sendAns, 250); } });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b?.dataset.as) join(b.dataset.as, '');
    if (b?.dataset.gone) net.send('p', { do: 'gone', id: me, i: +b.dataset.gone, step: v.step });
  });
  // Последний набранный текст дошлём ещё раз, чтобы не потерялся.
  setInterval(() => { if (v?.phase === 'fq' && v.timer && myAns) sendAns(); }, 1500);

  const screen = () => {
    const p = v.players.find(x => x.id === me), ph = v.phase, f = v.fin;
    if (!p) return `<main class="center join"><h1>${t('title')}</h1>${joining ? `<p>${t('connecting')}</p>` : `<form id="jf"><label for="nm">${t('name')}</label><input id="nm" maxlength="24" autocomplete="off" enterkeyhint="go"><button class="gold">${t('enter')}</button></form>`
      + (v.players.length ? `<p>${t('or')}</p><div class="chips">${v.players.map(x => `<button data-as="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : '')}</main>`;
    const top = `<header><b>${esc(p.name)}</b><span class="${p.score < 0 ? 'neg' : ''}">${num(p.score)}</span></header>`;
    let cls = '', body = '';
    const say = (big, sub = '') => `<div class="say"><p class="big">${big}</p>${sub ? `<p>${sub}</p>` : ''}</div>`;
    if (ph === 'question' && !v.cur.solo) {
      const b = v.buzz, mine = b.who === me, locked = Date.now() < lockTill;
      cls = mine ? 'first' : b.who || b.tried.includes(me) || b.up ? 'off' : locked ? 'early' : b.open && v.timer?.end ? 'armed' : 'idle';
      const label = mine ? t('first') : b.who ? `${t('answers')}: ${esc(nameOf(v, b.who))}` : b.tried.includes(me) ? t('tried') : b.up ? t('timeup') : locked ? t('early1') : cls === 'armed' ? (sentFor === b.id ? '…' : t('buzz')) : t('wait');
      const o = b.order.find(x => x.id === me);
      body = `<button class="buzz">${label}</button><p class="under">${o && b.who ? `${(o.ms / 1000).toFixed(2).replace('.', LANG === 'ru' ? ',' : '.')} ${LANG === 'ru' ? 'с' : 's'}` : cls === 'idle' ? t('ready') : ''}</p>` + (mine || cls === 'armed' ? clock(v) : '');
    } else if (ph === 'question') body = v.cur.solo === me ? say(t('first').split('!').pop().trim() || t('answers'), `${esc(v.cur.topic)}, ${num(v.cur.price)}`) + (v.timer ? clock(v) : '') : say(`${t('solo')}: ${esc(nameOf(v, v.cur.solo))}`);
    else if (ph === 'lobby') body = say(t('hello'));
    else if (ph === 'intro') body = say(`${t('round')} ${v.round + 1}`, `${t('begins')}: ${esc(nameOf(v, v.chooser))}`);
    else if (ph === 'board') body = v.chooser === me ? say(t('yourPick')) : say(`${t('chooses')}: ${esc(nameOf(v, v.chooser))}`);
    else if (ph === 'cat') body = say(t('cat'), t('catHint'));
    else if (ph === 'bet') body = say(t('bet'), t('betHint'));
    else if (ph === 'free') body = say(t('free'), `${t('answers')}: ${esc(nameOf(v, v.cur.solo))}`);
    else if (ph === 'answer') body = say(esc(v.cur.a), t('answer'));
    else if (ph === 'over') { const pos = v.players.filter(x => x.score > p.score).length + 1; body = say(pos === 1 ? t('winner') + '!' : `${pos} / ${v.players.length}`, `${num(p.score)}`); }
    else if (!f.order.includes(me)) body = say(t('notIn'), t('watch'));
    else if (ph === 'ftopics') body = f.turn === me ? say(t('yourGone')) + `<div class="col">${f.topics.map((x, i) => f.gone.includes(i) ? '' : `<button data-gone="${i}">${esc(x)}</button>`).join('')}</div>` : say(`${t('removes')}: ${esc(nameOf(v, f.turn))}`);
    else if (ph === 'fbets') body = f.has.includes(me) ? say(t('sent'), bet ? num(bet) : '') : `<form id="bf"><p class="big">${esc(f.topics[f.topic])}</p><label for="bt">${t('yourBet')}, ${t('upTo')} ${num(p.score)}</label><input id="bt" type="number" inputmode="numeric" min="1" max="${p.score}"><button class="gold">${t('send')}</button></form>`;
    else if (ph === 'fq') body = `<div class="fq"><p>${esc(f.q)}</p>` + (v.timer ? `<label for="an">${t('yourAns')}</label><input id="an" maxlength="120" autocomplete="off"><p class="under">${t('saved')}</p>${clock(v)}` : `<p class="under">${t('ready')}</p>`) + '</div>';
    else body = say(t('closed'), myAns ? esc(myAns) : t('watch'));
    return `<main class="play ${cls}">${top}${body}</main>`;
  };
  const draw = () => {
    if (!v) return paint(el, `<main class="center"><h1>${t('title')}</h1><p>${t('connecting')}</p></main>`);
    if (Date.now() - heard > 9000) return paint(el, `<main class="center"><h1>${t('title')}</h1><p class="lost">${t('lost')}</p></main>`);
    if (paint(el, screen())) { const a = el.querySelector('#an'); if (a && !a.value && myAns) a.value = myAns; }
    tickTimers(v.timer, skew || 0);
  };
  setInterval(draw, 100);
  addEventListener('pointerdown', awake, { once: true });
  draw();
}
