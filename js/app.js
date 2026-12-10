/* Voxelia as an app: install button, offline files, fullscreen with keyboard lock,
   and a check before the page closes so Ctrl+W can't throw you out of a world. */
(function () {
  const web = location.protocol.startsWith('http') && !/claude/.test(location.hostname);
  if (web && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline cache', e));

  // Install button (Chrome, Edge, Android). On iPad/iPhone: Share → Add to Home Screen.
  let promptEvt = null;
  const btn = $('#bInstall');
  const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvt = e; if (!installed()) btn.classList.remove('hidden'); });
  window.addEventListener('appinstalled', () => { btn.classList.add('hidden'); toast('Voxelia is installed — open it from your apps'); });
  btn.addEventListener('click', async () => { if (!promptEvt) return; promptEvt.prompt(); try { await promptEvt.userChoice; } catch (e) { } promptEvt = null; btn.classList.add('hidden'); });
  if (/iPad|iPhone|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document && web && !installed()) { $('#iosHint').classList.remove('hidden'); }

  // Fullscreen + keyboard lock: in fullscreen, Ctrl+W, Ctrl+T and Alt+Tab-style shortcuts go to the game, not the browser.
  window.goFullscreen = function () {
    if (!settings.fullscreen || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    try {
      const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) p.then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock().catch(() => { }); }).catch(() => { });
    } catch (e) { }
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); });

  // Block Ctrl/Cmd+W where the browser lets a page see it, and ask before leaving a world.
  window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyW' || e.code === 'KeyS' || e.code === 'KeyD')) { if (G.state === 'play') e.preventDefault(); } }, true);
  window.addEventListener('beforeunload', e => { if (G.state === 'play' || G.state === 'loading') { saveWorld(); e.preventDefault(); e.returnValue = ''; return ''; } });
})();
