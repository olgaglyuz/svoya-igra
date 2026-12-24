// Редактор наборов вопросов. Сохраняет сам, в браузере этого компьютера.
function startEditor(packs, id, onClose, demo) {
  const el = document.getElementById('editor'), ru = LANG === 'ru';
  const W = ru ? { back: 'К игре', packs: 'Наборы', add: 'Новый набор', copy: 'Копия', del: 'Удалить набор', sureDel: 'Точно удалить?', tip: 'Можно приложить', none: 'Только текст', audio: 'Песня', video: 'Видео', image: 'Картинка', pick: 'Выбрать файл', orUrl: 'или ссылка на YouTube или файл', orImg: 'или ссылка на картинку', from: 'с 0:00', to: 'по 0:20', try: 'Проверить', stopT: 'Закрыть просмотр', media: 'Песня, видео или картинка', wait: 'Сохраняем файл…', noSrc: 'Сначала выберите файл или вставьте ссылку', long: 'Не удалось сохранить файл: в браузере нет места', name: 'Название набора', round: 'Раунд', final: 'Финал', addR: 'Добавить раунд', delR: 'Удалить раунд', addT: 'Добавить тему', delT: 'Удалить тему', topic: 'Тема', q: 'Вопрос', a: 'Ответ', kind: 'Тип', plain: 'Обычный', cat: 'Кот в мешке', bet: 'Аукцион', free: 'От спонсора', ct: 'Тема кота', addF: 'Добавить тему финала', paste: 'Вставить текстом', file: 'Сохранить в файл', open: 'Открыть файл', saved: 'Сохранено', full: 'Не сохранилось: память браузера недоступна или заполнена. Скопируйте вопросы текстом', load: 'Создать набор из текста', cur: 'Текст этого набора', copyT: 'Скопировать', copied: 'Скопировано', empty: 'Не нашлось ни одного вопроса. Проверьте, что у тем стоит ## и вопрос отделён от ответа чертой |', help: 'Раунд начинается с #, тема с ##. Дальше по строке на вопрос, от дешёвого к дорогому: вопрос | ответ. Перед вопросом можно поставить [кот: тема] [ставка] или [спонсор], а ещё [песня: ссылка 1:05-1:20], [видео: ссылка] или [картинка: ссылка]. В финале: тема | вопрос | ответ.', nf: 'Финала пока нет. Без него игра закончится после последнего раунда.', here: 'Наборы хранятся в этом браузере. Чтобы перенести их на другой компьютер, сохраните файл.', imported: 'Набор из файла' }
    : { back: 'Back to the game', packs: 'Sets', add: 'New set', copy: 'Copy', del: 'Delete set', sureDel: 'Really delete?', tip: 'You could add', none: 'Text only', audio: 'Song', video: 'Video', image: 'Picture', pick: 'Choose a file', orUrl: 'or a YouTube or file link', orImg: 'or a picture link', from: 'from 0:00', to: 'to 0:20', try: 'Check', stopT: 'Close preview', media: 'Song, video or picture', wait: 'Saving the file…', noSrc: 'Choose a file or paste a link first', long: 'Could not save the file: the browser is out of space', name: 'Set name', round: 'Round', final: 'Final', addR: 'Add a round', delR: 'Delete round', addT: 'Add a topic', delT: 'Delete topic', topic: 'Topic', q: 'Question', a: 'Answer', kind: 'Type', plain: 'Regular', cat: 'Pig in a poke', bet: 'Auction', free: 'Sponsor', ct: 'Hidden topic', addF: 'Add a final topic', paste: 'Paste as text', file: 'Save to a file', open: 'Open a file', saved: 'Saved', full: 'Not saved: browser storage is unavailable or full. Copy the questions as text', load: 'Create a set from the text', cur: 'Text of this set', copyT: 'Copy', copied: 'Copied', empty: 'No questions found. Check that topics start with ## and that | separates question and answer', help: 'A round starts with #, a topic with ##. Then one line per question, cheapest first: question | answer. Put [cat: topic] [bet] or [free] before a question to make it special, and [audio: link 1:05-1:20], [video: link] or [image: link] to add media. In the final: topic | question | answer.', nf: 'No final yet. Without one the game ends after the last round.', here: 'Sets are kept in this browser. Save a file to move them to another computer.', imported: 'Set from a file' };
  let tab = 0, text = null, note = '';
  const P = () => packs.find(p => p.id === id) || packs[0];
  const save = () => { const ok = mem.set('sv-packs', packs), n = el.querySelector('#note'); if (n) { n.textContent = ok ? W.saved : W.full; n.classList.toggle('bad', !ok); } };
  const opt = (v, cur, l) => `<option value="${v}" ${v === (cur || '') ? 'selected' : ''}>${l}</option>`;
  const mediaHtml = (m, ti, qi) => { const k = m?.kind || '', at = `${ti}.${qi}`, id = `${ti}-${qi}`; return `<div class="mrow"><select id="mk${id}" data-m="${at}.kind" aria-label="${W.media}">${opt('', k, W.none)}${['audio', 'video', 'image'].map(x => opt(x, k, W[x])).join('')}</select>${!k ? '' :
    `<label class="btn">${m.id ? esc(m.name || W.pick) : W.pick}<input type="file" id="mf${id}" data-m="${at}.file" accept="${k === 'audio' ? 'audio/*,video/*' : k + '/*'}" hidden></label><input id="mu${id}" data-m="${at}.url" type="url" value="${esc(m.url)}" placeholder="${k === 'image' ? W.orImg : W.orUrl}" aria-label="${k === 'image' ? W.orImg : W.orUrl}">`
    + (k === 'image' ? '' : `<input id="ma${id}" class="tm" data-m="${at}.from" value="${esc(m.from)}" placeholder="${W.from}" aria-label="${W.from}"><input id="mb${id}" class="tm" data-m="${at}.to" value="${esc(m.to)}" placeholder="${W.to}" aria-label="${W.to}">`) + `<button data-e="try" data-at="${at}">${W.try}</button>`}</div>`; };
  const topicHtml = (tp, ti, r) => `<details class="topic" id="tp${ti}" ${ti === 0 ? 'open' : ''}><summary><span>${esc(tp.name || W.topic + ' ' + (ti + 1))}</span><small>${tp.qs.filter(Game.filled).length}/5</small></summary>
    <label for="tn${ti}">${W.topic}</label><input id="tn${ti}" data-p="t.${ti}.name" value="${esc(tp.name)}">
    ${tp.qs.map((q, qi) => `<fieldset><legend>${Game.price(r, qi)}</legend><textarea id="q${ti}-${qi}" rows="2" data-p="q.${ti}.${qi}.q" placeholder="${W.q}" aria-label="${W.q}">${esc(q.q)}</textarea><input id="a${ti}-${qi}" data-p="q.${ti}.${qi}.a" value="${esc(q.a)}" placeholder="${W.a}" aria-label="${W.a}">
      <select id="k${ti}-${qi}" data-p="q.${ti}.${qi}.type" aria-label="${W.kind}">${opt('', q.type, W.plain)}${opt('cat', q.type, W.cat)}${opt('bet', q.type, W.bet)}${opt('free', q.type, W.free)}</select>${q.type === 'cat' ? `<input id="c${ti}-${qi}" data-p="q.${ti}.${qi}.ct" value="${esc(q.ct)}" placeholder="${W.ct}" aria-label="${W.ct}">` : ''}${mediaHtml(q.m, ti, qi)}${q.h && !Media.has(q.m) ? `<p class="hint tip">${W.tip}: ${esc(q.h)}</p>` : ''}</fieldset>`).join('')}
    <button data-e="delT" data-i="${ti}" data-sure="${W.sureDel}">${W.delT}</button></details>`;
  const html = () => {
    const p = P(), fin = tab === p.rounds.length, r = p.rounds[tab];
    return `<header><button class="gold" data-e="back">${W.back}</button><select id="ep" aria-label="${W.packs}">${packs.map(x => `<option value="${esc(x.id)}" ${x === p ? 'selected' : ''}>${esc(x.name || '…')}</option>`).join('')}</select>
      <button data-e="add">${W.add}</button><button data-e="copy">${W.copy}</button><button data-e="text">${W.paste}</button>${demo ? '' : `<button data-e="file">${W.file}</button>`}<label class="btn">${W.open}<input id="ef" type="file" hidden></label><button data-e="del" data-sure="${W.sureDel}">${W.del}</button><span id="note" role="status">${esc(note)}</span></header>
      ${text !== null ? `<section class="paste"><p>${W.help}</p><label for="et">${W.cur}</label><textarea id="et" rows="18">${esc(text)}</textarea><p><button class="gold" data-e="load">${W.load}</button> <button data-e="copyT">${W.copyT}</button> <button data-e="text">${t('close')}</button></p></section>` : `
      <section><label for="en">${W.name}</label><input id="en" data-p="n" value="${esc(p.name)}"><p class="hint">${W.here}</p>
      <div class="tabs">${p.rounds.map((_, i) => `<button data-e="tab" data-i="${i}" aria-pressed="${i === tab}">${W.round} ${i + 1}</button>`).join('')}<button data-e="tab" data-i="${p.rounds.length}" aria-pressed="${fin}">${W.final}</button>${p.rounds.length < 4 ? `<button data-e="addR">${W.addR}</button>` : ''}</div>
      ${fin ? (p.final.length ? '' : `<p>${W.nf}</p>`) + p.final.map((f, i) => `<fieldset class="fin"><input id="ft${i}" data-p="f.${i}.topic" value="${esc(f.topic)}" placeholder="${W.topic}" aria-label="${W.topic}"><textarea id="fq${i}" rows="2" data-p="f.${i}.q" placeholder="${W.q}" aria-label="${W.q}">${esc(f.q)}</textarea><input id="fa${i}" data-p="f.${i}.a" value="${esc(f.a)}" placeholder="${W.a}" aria-label="${W.a}"><button data-e="delF" data-i="${i}" data-sure="${W.sureDel}">${W.delT}</button></fieldset>`).join('') + `<button data-e="addF">${W.addF}</button>`
      : r.topics.map((x, i) => topicHtml(x, i, tab)).join('') + `<p>${r.topics.length < 6 ? `<button data-e="addT">${W.addT}</button> ` : ''}${p.rounds.length > 1 ? `<button data-e="delR" data-sure="${W.sureDel}">${W.delR}</button>` : ''}</p>`}</section>`}`;
  };
  // Поля пересоздаются целиком только при смене структуры, при наборе текста разметка не трогается.
  const draw = () => { const open = [...el.querySelectorAll('details[open]')].map(d => d.id), had = el.querySelector('details'); el.innerHTML = html(); if (had) el.querySelectorAll('details').forEach(d => d.open = open.includes(d.id)); };
  const fresh = () => { el.innerHTML = html(); };
  el.hidden = false; fresh(); scrollTo(0, 0);
  const own = new AbortController(), o = { signal: own.signal };
  const tell = (msg, bad) => { const n = el.querySelector('#note'); n.textContent = msg; n.classList.toggle('bad', !!bad); };
  let peek = null;
  const peekEnd = () => { peek?.clear(); peek = null; el.querySelector('.peekbox')?.remove(); };
  const setMedia = async (at, key, x) => {
    const q = P().rounds[tab].topics[at[0]].qs[at[1]];
    if (key === 'kind') { peekEnd(); if (x) q.m = { ...q.m, kind: x }; else delete q.m; draw(); return save(); }
    if (key === 'file') {
      if (!x) return;
      tell(W.wait);
      try { const id = await Media.put(x), kind = Media.kindOf(x); q.m = { kind: q.m.kind === 'audio' && kind === 'video' ? 'audio' : kind || q.m.kind, id, name: x.name, from: q.m.from, to: q.m.to }; }
      catch { return tell(W.long, true); }
      peekEnd(); draw(); return save();
    }
    q.m[key] = x.trim();
    if (key === 'url' && q.m.url) { delete q.m.id; delete q.m.name; }
    save();
  };
  for (const ev of ['input', 'change']) el.addEventListener(ev, e => {
    const d = e.target.dataset.m?.split('.');
    if (!d || (ev === 'input') === ['kind', 'file'].includes(d[2])) return;
    setMedia([+d[0], +d[1]], d[2], d[2] === 'file' ? e.target.files[0] : e.target.value);
  }, o);
  el.addEventListener('input', e => {
    const path = e.target.dataset.p?.split('.');
    if (!path) return;
    const p = P(), x = e.target.value;
    if (path[0] === 'n') { p.name = x; el.querySelector('#ep').selectedOptions[0].textContent = x || '…'; }
    if (path[0] === 't') { p.rounds[tab].topics[+path[1]].name = x; e.target.closest('details').querySelector('summary span').textContent = x || W.topic; }
    if (path[0] === 'q') { const tp = p.rounds[tab].topics[+path[1]]; tp.qs[+path[2]][path[3]] = x; e.target.closest('details').querySelector('summary small').textContent = tp.qs.filter(Game.filled).length + '/5'; }
    if (path[0] === 'f') p.final[+path[1]][path[2]] = x;
    save();
    if (path[3] === 'type') draw();
  }, o);
  el.addEventListener('change', async e => {
    if (e.target.id === 'ep') { id = e.target.value; tab = 0; text = null; note = ''; fresh(); }
    if (e.target.id === 'ef' && e.target.files[0]) { const i = e.target, f = i.files[0]; try { const p = await Media.unpack(f); if (p) return add({ ...p, id: Packs.blank().id }); } catch { return tell(W.empty, true); } finally { i.value = ''; } load(await f.text(), f.name.replace(/\.\w+$/, '') || W.imported); }
  }, o);
  const load = (txt, name) => {
    const p = Packs.parse(txt, name);
    if (!Packs.count(p)) { const n = el.querySelector('#note'); n.textContent = W.empty; n.classList.add('bad'); return; }
    add(p);
  };
  const add = p => { packs.push(p); id = p.id; tab = 0; text = null; note = ''; fresh(); save(); };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-e]');
    if (!b || !confirmed(b)) return;
    const p = P(), i = +b.dataset.i, go = b.dataset.e;
    note = '';
    peekEnd();
    if (go === 'stop') return;
    if (go === 'try') {
      const [ti, qi] = b.dataset.at.split('.').map(Number), m = p.rounds[tab].topics[ti].qs[qi].m;
      if (!Media.has(m)) return tell(W.noSrc, true);
      b.parentElement.insertAdjacentHTML('afterend', `<div class="peekbox"><div></div><button data-e="stop">${W.stopT}</button></div>`);
      peek = new Media.Player(el.querySelector('.peekbox div'), { end: () => {} });
      peek.load(m, 'peek'); return peek.set(true, 0);
    }
    if (go === 'back') { own.abort(); el.hidden = true; el.innerHTML = ''; return onClose(packs, P().id); }
    if (go === 'copyT') return void navigator.clipboard?.writeText(el.querySelector('#et').value).then(() => b.textContent = W.copied, () => el.querySelector('#et').select());
    if (go === 'load') return load(el.querySelector('#et').value, p.name + ' 2');
    if (go === 'file') { tell(W.wait); Media.pack(p).then(blob => { tell(''); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (p.name.replace(/[\\/:*?"<>|]/g, '') || 'pack') + '.svoyak'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }, () => tell(W.long, true)); return; }
    if (go === 'text') { text = text === null ? Packs.text(p) : null; return fresh(); }
    if (go === 'add') { const n = Packs.blank(ru ? 'Новый набор' : 'New set'); packs.push(n); id = n.id; tab = 0; text = null; }
    if (go === 'copy') { const n = { ...JSON.parse(JSON.stringify(p)), id: Packs.blank().id, name: p.name + ' 2' }; packs.push(n); id = n.id; }
    if (go === 'del') { packs = packs.filter(x => x !== p); if (!packs.length) packs = [Packs.demo()]; id = packs[0].id; tab = 0; text = null; }
    if (go === 'tab') tab = i;
    if (go === 'addR') { p.rounds.push(Packs.blankRound()); tab = p.rounds.length - 1; }
    if (go === 'delR') { p.rounds.splice(tab, 1); tab = 0; }
    if (go === 'addT') p.rounds[tab].topics.push(Packs.blankTopic());
    if (go === 'delT') p.rounds[tab].topics.splice(i, 1);
    if (go === 'addF') p.final.push({ topic: '', q: '', a: '' });
    if (go === 'delF') p.final.splice(i, 1);
    if (go === 'addT') { draw(); const d = el.querySelector('#tp' + (p.rounds[tab].topics.length - 1)); d.open = true; d.querySelector('input').focus(); } else if (['addF', 'delF', 'delT'].includes(go)) draw(); else fresh();
    save();
  }, o);
}
