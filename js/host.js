// Пульт ведущего: один и тот же вид на телефоне и поверх табло.
const nameOf = (v, id) => v.players.find(p => p.id === id)?.name || '';

function hostHtml(v, small) {
  const btn = (cmd, label, cls = '', more = '') => `<button class="${cls}" data-c='${esc(JSON.stringify(cmd))}' ${more}>${label}</button>`;
  const flow = o => ({ ...o, step: v.step });
  const c = v.cur, f = v.fin, ph = v.phase;
  const secret = txt => small ? `<button class="peek" type="button"><span>${t('seeAnswer')}</span><b>${esc(txt)}</b></button>` : `<p class="secret"><small>${t('answer')}</small>${esc(txt)}</p>`;
  const qa = (q, a) => (small ? '' : `<p class="hq">${esc(q)}</p>`) + secret(a);
  const media = m => !m ? '' : m.kind === 'image' ? `<p class="hint">${t('mPic')}</p>` : `<div class="media">${btn({ do: 'media', op: m.on ? 'pause' : 'play' }, t(m.on ? 'mPause' : 'mPlay_' + m.kind), 'blue')}${btn({ do: 'media', op: 'again' }, t('mAgain'))}</div>`;
  const head = c ? `<p class="htop"><b>${esc(c.topic)}</b><span>${num(c.price)}</span></p>` : '';
  let h = '';
  if (ph === 'lobby') h = `<p class="big">${t('players')}: ${v.players.length}</p>` + (v.players.length ? btn({ do: 'start' }, t('start'), 'gold') : `<p>${t('nobody')}</p>`);
  if (ph === 'intro') h = `<p class="big">${t('round')} ${v.round + 1}</p><p>${t('begins')}: <b>${esc(nameOf(v, v.chooser))}</b></p>` + btn(flow({ do: 'go' }), t('go'), 'gold');
  if (ph === 'board') h = `<p>${t('chooses')}: <b>${esc(nameOf(v, v.chooser))}</b>. ${t('pickCell')}</p><div class="hboard">` + v.board.map((x, ti) =>
    `<p>${esc(x.n)}</p><div>` + x.c.map((p, qi) => p ? btn(flow({ do: 'pick', t: ti, q: qi }), num(p), !small && v.types?.[ti][qi] ? 'sp-' + v.types[ti][qi] : '') : '<i></i>').join('') + '</div>').join('') + '</div>'
    + btn(flow({ do: 'endRound' }), t('skip'), 'dim', `data-sure="${t('sureSkip')}"`);
  if (ph === 'cat') {
    const to = v.players.filter(p => p.id !== v.chooser || v.players.length === 1);
    h = head + `<p class="big">${t('cat')}</p><p>${t('giveTo')} ${t('forPrice')}</p>` + to.map(p => `<div class="give"><b>${esc(p.name)}</b>` + [v.low, v.top].map(x => btn(flow({ do: 'cat', id: p.id, v: x }), num(x), 'blue')).join('') + '</div>').join('') + (small ? '' : qa(c.q, c.a));
  }
  if (ph === 'bet') h = head + `<p class="big">${t('bet')}</p><p>${t('whoWon')}</p>` + v.players.map((p, i) => {
    const max = Math.max(c.price, p.score);
    return `<div class="give"><b>${esc(p.name)}</b><input id="bid${i}" type="number" inputmode="numeric" min="${c.price}" max="${max}" step="100" value="${c.price}" aria-label="${t('stake')}: ${esc(p.name)}">`
      + (max > c.price ? `<button class="blue" data-fill="bid${i}" data-v="${max}">${t('allin')}</button>` : '') + btn(flow({ do: 'bid', id: p.id }), t('play'), 'gold', `data-from="bid${i}"`) + '</div>';
  }).join('') + (small ? '' : qa(c.q, c.a));
  if (ph === 'free') h = head + `<p class="big">${t('free')}</p><p>${t('answers')}: <b>${esc(nameOf(v, c.solo))}</b>. ${t('freeHint')}</p>` + btn(flow({ do: 'free' }), t('toAsk'), 'gold') + (small ? '' : qa(c.q, c.a));
  if (ph === 'question') {
    const b = v.buzz;
    h = head + qa(c.q, c.a) + media(c.m);
    if (b.who) {
      h += `<p class="who">${t('answers')}: <b>${esc(nameOf(v, b.who))}</b></p>` + clock(v) + `<div class="pair">${btn(flow({ do: 'right' }), t('right'), 'yes')}${btn(flow({ do: 'wrong' }), t('wrong'), 'no')}</div>`;
    } else {
      h += b.open ? clock(v) + `<p>${t('press')}</p>` : b.up ? `<p class="who">${t('timeup')}</p>`
        : `<p>${c.solo ? `${t('answers')}: <b>${esc(nameOf(v, c.solo))}</b>` : t('read')}</p>` + btn(flow({ do: 'open' }), c.solo ? t('openSolo') : t('open'), 'gold');
      h += btn(flow({ do: 'none' }), t('none'), b.up ? 'gold' : 'dim');
      if (b.open && !c.solo) h += `<p class="hint">${t('whoFirst')}</p><div class="chips">` + v.players.filter(p => !b.tried.includes(p.id)).map(p => btn(flow({ do: 'first', id: p.id }), esc(p.name))).join('') + '</div>';
    }
  }
  if (ph === 'answer') h = head + `<p class="secret"><small>${t('answer')}</small>${esc(c.a)}</p><p>${c.won ? `<b>${esc(nameOf(v, c.won))}</b> +${num(c.price)}` : t('nobodyKnew')}</p>` + btn(flow({ do: 'next' }), t('next'), 'gold');
  if (ph === 'ftopics') h = `<p class="big">${t('final')}</p><p>${t('removes')}: <b>${esc(nameOf(v, f.turn))}</b></p><div class="col">` + f.topics.map((x, i) => f.gone.includes(i) ? '' : btn(flow({ do: 'gone', i }), esc(x))).join('') + '</div>';
  if (ph === 'fbets') h = `<p class="big">${esc(f.topics[f.topic])}</p><p>${t('bets')}</p>` + f.order.map((id, i) => {
    const p = v.players.find(x => x.id === id);
    return `<div class="give"><b>${esc(p.name)}</b>` + (f.bets[id] ? `<span>${small ? t('done') : num(f.bets[id])}</span>` : `<input id="fb${i}" type="${small ? 'password' : 'number'}" autocomplete="off" inputmode="numeric" placeholder="1–${p.score}" aria-label="${t('stake')}: ${esc(p.name)}">` + btn({ do: 'fbet', id }, t('send'), 'blue', `data-from="fb${i}"`)) + '</div>';
  }).join('') + btn(flow({ do: 'fask' }), t('toAsk'), f.order.every(i => f.bets[i]) ? 'gold' : 'dim');
  if (ph === 'fq') h = `<p class="htop"><b>${esc(f.topics[f.topic])}</b></p>` + qa(f.q, f.a) + (v.timer ? clock(v) + `<p>${t('writes')}: ${f.wrote.length} ${t('of')} ${f.order.length}</p>` + btn(flow({ do: 'fstop' }), t('stop'), 'dim') : btn(flow({ do: 'frun' }), t('run'), 'gold'));
  if (ph === 'fjudge') {
    const x = f.show;
    h = qa(f.q, f.a) + `<p class="who"><b>${esc(nameOf(v, x.id))}</b>: ${x.text ? `«${esc(x.text)}»` : silent(v, x.id)}</p>`
      + (x.bet === null ? `<div class="pair">${btn(flow({ do: 'judge', ok: true }), t('right'), 'yes')}${btn(flow({ do: 'judge', ok: false }), t('wrong'), 'no')}</div>` : `<p class="big">${x.ok ? '+' : '−'}${num(x.bet)}</p>` + btn(flow({ do: 'judge' }), t('nextOne'), 'gold'));
  }
  if (ph === 'fdone') h = qa(f.q, f.a) + btn(flow({ do: 'fend' }), t('finish'), 'gold');
  if (ph === 'over') h = `<p class="big">${t('over')}</p>` + btn({ do: 'lobby' }, t('again'), 'gold', `data-sure="${t('sureNew')}"`);

  const tools = `<div class="chips tools">${v.timer && ph !== 'fjudge' && !v.buzz?.up ? btn(flow({ do: 'pause' }), v.timer.end ? t('pause') : t('resume')) : ''}${v.undo ? btn({ do: 'undo' }, t('undo')) : ''}</div>`;
  const people = `<details id="hp${small ? 's' : ''}" ${small ? '' : 'class="people"'}><summary>${t('scores')}</summary>` + v.players.map((p, i) => `<div class="man"><b><i class="${p.on ? 'on' : ''}"></i>${esc(p.name)}</b><input id="sc${small ? 's' : ''}${i}" type="number" step="100" value="${p.score}" aria-label="${esc(p.name)}">`
    + btn({ do: 'score', id: p.id }, t('setScore'), '', `data-from="sc${small ? 's' : ''}${i}"`) + (ph === 'board' && p.id !== v.chooser ? btn({ do: 'chooser', id: p.id }, t('makeChooser')) : '') + btn({ do: 'kick', id: p.id }, t('kick'), 'dim', `data-sure="${t('sure')}"`) + '</div>').join('')
    + (ph !== 'lobby' && ph !== 'over' ? btn({ do: 'lobby' }, t('again'), 'dim', `data-sure="${t('sureNew')}"`) : '') + '</details>';
  return `<div class="hmain">${h}</div>${tools}${people}`;
}
// Игрок без телефона называет ответ в финале вслух.
const silent = (v, id) => v.players.find(p => p.id === id)?.on ? t('nothing') : t('aloud');
const clock = v => `<p class="clock"><b data-sec></b><i><u data-bar></u></i>${v.timer && !v.timer.end && v.timer.left ? t('paused') : ''}</p>`;

function hostClicks(el, send) {
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.fill) { el.querySelector('#' + b.dataset.fill).value = b.dataset.v; return; }
    if (!b.dataset.c || !confirmed(b)) return;
    const c = JSON.parse(b.dataset.c);
    if (b.dataset.from) { const i = el.querySelector('#' + b.dataset.from); if (!i.value.trim()) return i.focus(); c.v = +i.value; if (i.type === 'password') i.value = ''; }
    b.disabled = true; setTimeout(() => b.disabled = false, 600);
    navigator.vibrate?.(15);
    send(c);
  });
}
// Счёт в полях пульта должен следовать за игрой, пока ведущий его не правит.
function syncScores(el, v) {
  v.players.forEach((p, i) => { for (const id of ['sc' + i, 'scs' + i]) { const x = el.querySelector('#' + id); if (x && document.activeElement !== x) x.value = p.score; } });
}

function startHost(room, all, host) {
  const el = document.getElementById('app'), pending = new Map();
  document.body.className = 'phone hostphone';
  let v = null, heard = 0, skew = 0, best = 1e9;
  const net = new Room(room, { all, host }, ['h', 's'], (ch, m) => {
    if (ch === 's' && m.pong && m.pong.t0 && m.pong.id === me) return sync(m.pong);
    if (ch !== 'h' || (v && (m.ep < v.ep || m.ep === v.ep && m.seq < v.seq))) return;
    heard = Date.now(); v = m; LANG = v.lang;
    v.acks.forEach(i => pending.delete(i));
    draw();
  }, () => draw());
  const me = 'h' + rnd(6);
  const sync = p => { const rtt = Date.now() - p.t0; if (rtt < best) { best = rtt; skew = p.ts - (p.t0 + rtt / 2); } };
  const send = c => { const m = { id: rnd(6), c, n: 0 }; pending.set(m.id, m); net.send('c', m); };
  setInterval(() => { for (const m of pending.values()) { if (++m.n > 6) pending.delete(m.id); else net.send('c', m); } }, 800);
  const ping = () => net.send('p', { do: 'ping', id: me, t0: Date.now() });
  setInterval(ping, 4000); setTimeout(ping, 1200);
  const draw = () => {
    if (!v) return paint(el, `<main class="center"><h1>${t('remote')}</h1><p>${t('connecting')}</p></main>`);
    const off = Date.now() - heard > 9000;
    paint(el, `<main class="host">${off ? `<p class="lost">${t('lost')}</p>` : ''}${hostHtml(v, false)}</main>`);
    syncScores(el, v); tickTimers(v.timer, skew);
  };
  hostClicks(el, send);
  setInterval(() => { if (v) { draw(); } }, 200);
  addEventListener('pointerdown', awake, { once: true });
  draw();
}
