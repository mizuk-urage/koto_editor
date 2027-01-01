(() => {
  const update = document.getElementById('update-button');
  const result = document.getElementById('update-status');
  if (location.protocol === 'file:') {
    result.textContent = '更新は公開版・インストール版で利用できます。';
    return;
  }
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

  function waitFor(worker, states) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(false), 45000);
      function finish(ok) {
        clearTimeout(timer);
        worker.removeEventListener('statechange', check);
        if (ok) resolve();
        else reject(new Error('Update failed'));
      }
      function check() {
        if (worker.state === 'redundant') finish(false);
        else if (states.includes(worker.state)) finish(true);
      }
      worker.addEventListener('statechange', check);
      check();
    });
  }

  function activeVersion(worker) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => {
        channel.port1.close();
        reject(new Error('No version response'));
      }, 3000);
      channel.port1.onmessage = event => {
        clearTimeout(timer);
        channel.port1.close();
        resolve('v' + event.data);
      };
      worker.postMessage('VERSION', [channel.port2]);
    });
  }

  async function applyUpdate(registration) {
    update.disabled = true;
    result.textContent = '最新版を確認中…';
    try {
      if (!registration.waiting && !registration.installing) await registration.update();
      const worker = registration.installing;
      if (worker) {
        result.textContent = '更新ファイルを取得中…';
        await waitFor(worker, ['installed','activating','activated']);
      }
      const pending = registration.waiting;
      if (!pending && await activeVersion(registration.active) === document.querySelector('.version').textContent) {
        result.textContent = 'すでに最新版です。';
        return;
      }
      result.textContent = '更新を適用中…';
      if (pending) {
        pending.postMessage('APPLY_UPDATE');
        await waitFor(pending, ['activated']);
      }
      // Save immediately before reloading, including edits during download.
      document.activeElement?.blur();
      try {
        localStorage.setItem('koto_state', JSON.stringify(STATE));
      } catch {
        result.textContent = '楽譜を一時保存できません。JSON出力で保存してから開き直してください。';
        return;
      }
      location.reload();
    } catch {
      result.textContent = navigator.onLine
        ? '更新を確認できませんでした。時間をおいて再度お試しください。'
        : 'オフラインです。接続後にもう一度お試しください。';
    } finally {
      update.disabled = false;
    }
  }

  async function prepare() {
    const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
    function refresh() {
      if (registration.waiting && registration.active) {
        status.textContent = '更新があります。「最新版に更新」を押してください。';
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
    update.onclick = () => applyUpdate(registration);
    update.disabled = false;
    refresh();
  }
  prepare().catch(() => {
    status.textContent = 'オフライン利用には HTTPS と対応ブラウザが必要です。';
  });
})();
