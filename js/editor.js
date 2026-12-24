// Редактор наборов вопросов. Сохраняет сам, в браузере этого компьютера.
function startEditor(packs, id, onClose, demo) {
  const el = document.getElementById('editor'), ru = LANG === 'ru';
  const W = ru ? { back: 'К игре', packs: 'Наборы', add: 'Новый набор', copy: 'Копия', del: 'Удалить набор', sureDel: 'Точно удалить?', name: 'Название набора', round: 'Раунд', final: 'Финал', addR: 'Добавить раунд', delR: 'Удалить раунд', addT: 'Добавить тему', delT: 'Удалить тему', topic: 'Тема', q: 'Вопрос', a: 'Ответ', kind: 'Тип', plain: 'Обычный', cat: 'Кот в мешке', bet: 'Со ставкой', ct: 'Тема кота', addF: 'Добавить тему финала', paste: 'Вставить текстом', file: 'Сохранить в файл', open: 'Открыть файл', saved: 'Сохранено', full: 'Не сохранилось: память браузера недоступна или заполнена. Скопируйте вопросы текстом', load: 'Создать набор из текста', cur: 'Текст этого набора', copyT: 'Скопировать', copied: 'Скопировано', empty: 'Не нашлось ни одного вопроса. Проверьте, что у тем стоит ## и вопрос отделён от ответа чертой |', help: 'Раунд начинается с #, тема с ##. Дальше по строке на вопрос, от дешёвого к дорогому: вопрос | ответ. Перед вопросом можно поставить [кот: тема] или [ставка]. В финале: тема | вопрос | ответ.', nf: 'Финала пока нет. Без него игра закончится после последнего раунда.', here: 'Наборы хранятся в этом браузере. Чтобы перенести их на другой компьютер, сохраните файл.', imported: 'Набор из файла' }
    : { back: 'Back to the game', packs: 'Sets', add: 'New set', copy: 'Copy', del: 'Delete set', sureDel: 'Really delete?', name: 'Set name', round: 'Round', final: 'Final', addR: 'Add a round', delR: 'Delete round', addT: 'Add a topic', delT: 'Delete topic', topic: 'Topic', q: 'Question', a: 'Answer', kind: 'Type', plain: 'Regular', cat: 'Pig in a poke', bet: 'Auction', ct: 'Hidden topic', addF: 'Add a final topic', paste: 'Paste as text', file: 'Save to a file', open: 'Open a file', saved: 'Saved', full: 'Not saved: browser storage is unavailable or full. Copy the questions as text', load: 'Create a set from the text', cur: 'Text of this set', copyT: 'Copy', copied: 'Copied', empty: 'No questions found. Check that topics start with ## and that | separates question and answer', help: 'A round starts with #, a topic with ##. Then one line per question, cheapest first: question | answer. Put [cat: topic] or [bet] before a question to make it special. In the final: topic | question | answer.', nf: 'No final yet. Without one the game ends after the last round.', here: 'Sets are kept in this browser. Save a file to move them to another computer.', imported: 'Set from a file' };
  let tab = 0, text = null, note = '';
  const P = () => packs.find(p => p.id === id) || packs[0];
  const save = () => { const ok = mem.set('sv-packs', packs), n = el.querySelector('#note'); if (n) { n.textContent = ok ? W.saved : W.full; n.classList.toggle('bad', !ok); } };
  const opt = (v, cur, l) => `<option value="${v}" ${v === (cur || '') ? 'selected' : ''}>${l}</option>`;
  const topicHtml = (tp, ti, r) => `<details class="topic" id="tp${ti}" ${ti === 0 ? 'open' : ''}><summary><span>${esc(tp.name || W.topic + ' ' + (ti + 1))}</span><small>${tp.qs.filter(Game.filled).length}/5</small></summary>
    <label for="tn${ti}">${W.topic}</label><input id="tn${ti}" data-p="t.${ti}.name" value="${esc(tp.name)}">
    ${tp.qs.map((q, qi) => `<fieldset><legend>${Game.price(r, qi)}</legend><textarea id="q${ti}-${qi}" rows="2" data-p="q.${ti}.${qi}.q" placeholder="${W.q}" aria-label="${W.q}">${esc(q.q)}</textarea><input id="a${ti}-${qi}" data-p="q.${ti}.${qi}.a" value="${esc(q.a)}" placeholder="${W.a}" aria-label="${W.a}">
      <select id="k${ti}-${qi}" data-p="q.${ti}.${qi}.type" aria-label="${W.kind}">${opt('', q.type, W.plain)}${opt('cat', q.type, W.cat)}${opt('bet', q.type, W.bet)}</select>${q.type === 'cat' ? `<input id="c${ti}-${qi}" data-p="q.${ti}.${qi}.ct" value="${esc(q.ct)}" placeholder="${W.ct}" aria-label="${W.ct}">` : ''}</fieldset>`).join('')}
    <button data-e="delT" data-i="${ti}" data-sure="${W.sureDel}">${W.delT}</button></details>`;
  const html = () => {
    const p = P(), fin = tab === p.rounds.length, r = p.rounds[tab];
    return `<header><button class="gold" data-e="back">${W.back}</button><select id="ep" aria-label="${W.packs}">${packs.map(x => `<option value="${esc(x.id)}" ${x === p ? 'selected' : ''}>${esc(x.name || '…')}</option>`).join('')}</select>
      <button data-e="add">${W.add}</button><button data-e="copy">${W.copy}</button><button data-e="text">${W.paste}</button>${demo ? '' : `<button data-e="file">${W.file}</button>`}<label class="btn">${W.open}<input id="ef" type="file" accept=".txt,text/plain" hidden></label><button data-e="del" data-sure="${W.sureDel}">${W.del}</button><span id="note" role="status">${esc(note)}</span></header>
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
    if (e.target.id === 'ef' && e.target.files[0]) { const f = e.target.files[0]; load(await f.text(), f.name.replace(/\.\w+$/, '') || W.imported); }
  }, o);
  const load = (txt, name) => {
    const p = Packs.parse(txt, name);
    if (!Packs.count(p)) { const n = el.querySelector('#note'); n.textContent = W.empty; n.classList.add('bad'); return; }
    packs.push(p); id = p.id; tab = 0; text = null; note = ''; fresh(); save();
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-e]');
    if (!b || !confirmed(b)) return;
    const p = P(), i = +b.dataset.i, go = b.dataset.e;
    note = '';
    if (go === 'back') { own.abort(); el.hidden = true; el.innerHTML = ''; return onClose(packs, P().id); }
    if (go === 'copyT') return void navigator.clipboard?.writeText(el.querySelector('#et').value).then(() => b.textContent = W.copied, () => el.querySelector('#et').select());
    if (go === 'load') return load(el.querySelector('#et').value, p.name + ' 2');
    if (go === 'file') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Packs.text(p)], { type: 'text/plain' })); a.download = (p.name.replace(/[\\/:*?"<>|]/g, '') || 'pack') + '.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return; }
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
