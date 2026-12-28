// Runs before the app. GitHub lets a browser keep each file for ten minutes. Shortly after an update, a phone may therefore hold old and
// new files that do not fit together, and the app cannot start. Then this fetches all of them again and starts the app once more.
{
  const KEY = 'learn-french-again';
  const PAUSE = 10 * 60_000; // if it did not help, do not try for ever

  addEventListener('error', async (event) => {
    const fromCode = event.target === window || event.target.localName === 'script'; // not a picture, for example
    if (!fromCode || !document.querySelector('.problem')) return; // the learner sees the app, so leave it alone
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY)) < PAUSE) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      const files = performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => name.startsWith(location.origin) && /\.(js|css|json)$/.test(name));
      await Promise.all(files.map((name) => fetch(name, { cache: 'reload' })));
      location.reload();
    } catch { /* no connection, or a browser that keeps nothing: the message on the screen says what to do */ }
  }, true);
}
