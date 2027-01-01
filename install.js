(() => {
  if (location.protocol === 'file:') return;
  const panel = document.getElementById('app-install');
  const button = document.getElementById('install-button');
  const help = document.getElementById('install-help');
  const status = document.getElementById('offline-status');
  panel.hidden = false;
  button.hidden = matchMedia('(display-mode: standalone)').matches;
  let promptEvent;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    help.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    button.hidden = help.hidden = true;
    promptEvent = null;
  });
  button.onclick = async () => {
    if (!promptEvent) {
      help.hidden = !help.hidden;
      return;
    }
    const event = promptEvent;
    promptEvent = null;
    try {
      await event.prompt();
    } catch {
      help.hidden = false;
    }
  };

  async function prepare() {
    const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
    function refresh() {
      if (registration.waiting && registration.active) {
        status.textContent = '更新があります。編集画面をすべて閉じ、開き直してください。';
      } else if (registration.active?.state === 'activated') {
        status.textContent = 'オフラインで利用できます';
      } else if (!registration.installing && !registration.active) {
        status.textContent = 'オフライン準備に失敗しました。接続後に再読み込みしてください。';
      }
    }
    function watch() {
      registration.installing?.addEventListener('statechange', refresh);
      refresh();
    }
    registration.addEventListener('updatefound', watch);
    watch();
    await navigator.serviceWorker.ready;
    refresh();
  }
  prepare().catch(() => {
    status.textContent = 'オフライン利用には HTTPS と対応ブラウザが必要です。';
  });
})();
