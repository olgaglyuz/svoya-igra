(() => {
  const demo = !!window.DEMO, m = /^#([ph])=([\w-]+)\.([\w-]+)(?:\.([\w-]+))?$/.exec(location.hash);
  const say = k => document.getElementById('app').innerHTML = `<main class="center"><h1>${t('title')}</h1><p>${t(k)}</p></main>`;
  addEventListener('hashchange', () => location.reload());
  if (m?.[1] === 'h' && m[4]) return startHost(m[2], m[3], m[4]);
  if (m?.[1] === 'p') return startPlayer(m[2], m[3]);
  if (location.hash.length > 1 && !demo) return say('badLink');
  if (demo || !navigator.locks) return startDisplay(demo);
  // Две вкладки с одной игрой спорили бы друг с другом, поэтому пускаем только одну.
  navigator.locks.request('svoyak-screen', { ifAvailable: true }, lock => { if (!lock) { say('two'); return; } startDisplay(false); return new Promise(() => {}); });
})();
