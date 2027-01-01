'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('scores');
  const notice = byId('notice');
  const list = byId('files');
  const icons = {
    folder:'M2 6V5h7l3 3h10v12H2z M2 10h20',
    save:'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M8 21v-8h8v8',
    open:'M4 14v6h16v-6 M12 3v12 M7 10l5 5 5-5',
    export:'M4 14v6h16v-6 M12 15V3 M7 8l5-5 5 5',
    pen:'M4 15L16 3l5 5L9 20l-6 1z M13 6l5 5',
    page:'M4 3h11l5 5v13H4z M12 10v8 M8 14h8',
    print:'M6 8V3h12v5 M6 17H2V8h20v9h-4 M6 13h12v8H6z',
    help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2 M12 17h.1'
  };
  document.querySelectorAll('[data-icon]').forEach(el => {
    el.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[el.dataset.icon]+'"/></svg>');
  });
  byId('guide').onclick = () => byId('help-dialog').showModal();
  byId('print').onclick = () => window.print();

  let folder;
  let files = [];
  function remember(handle) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('koto-editor-folders', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('settings');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('settings', handle ? 'readwrite' : 'readonly');
        const store = transaction.objectStore('settings');
        let op;
        try {
          op = handle ? store.put(handle,'folder') : store.get('folder');
        } catch (error) {
          db.close();
          reject(error);
          return;
        }
        transaction.oncomplete = () => resolve(op.result);
        transaction.onabort = () => reject(transaction.error);
        db.close();
      };
    });
  }
  const setup = byId('setup');
  let folderLabel;
  const ready = remember().then(value => {
    folder = value?.handle ?? value;
    folderLabel = value?.label ?? folder?.name;
  }).catch(() => {});
  ready.then(() => {
    if (!folder && window.showDirectoryPicker && !document.querySelector('dialog[open]')) setup.showModal();
  });
  byId('later').onclick = () => setup.close();
  byId('grant').onclick = async () => {
    byId('setup-error').textContent = '';
    try {
      await choose(true);
      setup.close();
      notice.textContent = '保存先　' + folderLabel;
      if (dialog.open) await refresh();
    } catch (error) {
      if (!setup.open) return report(error);
      byId('setup-error').textContent = error.name === 'AbortError'
        ? '設定をキャンセルしました。'
        : '保存先を作成できません。書き込み可能な親フォルダーを選んでください。';
    }
  };
  async function choose(standard = false) {
    if (!window.showDirectoryPicker) throw Error('unsupported');
    const parent = await window.showDirectoryPicker({id:standard ? 'koto-root' : 'koto', mode:'readwrite', startIn:'documents'});
    let target = parent;
    if (standard) {
      const app = await parent.getDirectoryHandle('Koto Editor', {create:true});
      target = await app.getDirectoryHandle('楽譜', {create:true});
    }
    folder = target;
    folderLabel = standard ? parent.name + ' / Koto Editor / 楽譜' : target.name;
    await remember({handle:target, label:folderLabel}).catch(() => {
      alert('保存先を記憶できませんでした。次回は再設定が必要です。');
    });
  }
  async function authorize(mode) {
    await ready;
    if (!folder) await choose(true);
    if (await folder.requestPermission({mode}) !== 'granted') throw Error('denied');
  }
  function report(error) {
    if (error.name === 'AbortError') return;
    const message = !window.showDirectoryPicker ? 'Edge または Chrome で開くか、JSON読込・出力を利用してください。' :
      'フォルダーまたはファイルにアクセスできません。保存先と権限を確認してください。';
    (dialog.open ? list : notice).textContent = message;
  }
  function display() {
    list.replaceChildren();
    const query = byId('filter').value.toLowerCase();
    for (const {file,handle} of files) {
      if (!file.name.toLowerCase().includes(query)) continue;
      const row = document.createElement('button');
      row.textContent = file.name.slice(0,-5);
      const date = document.createElement('small');
      date.textContent = new Date(file.lastModified).toLocaleString('ja-JP',{dateStyle:'short',timeStyle:'short'});
      row.append(date);
      row.onclick = () => handle.getFile().then(openScore).catch(report);
      list.append(row);
    }
    if (!list.children.length) list.textContent = files.length ? '一致する楽譜がありません。' : 'このフォルダーに JSON ファイルはありません。';
  }
  async function refresh() {
    await ready;
    files = [];
    byId('folder-name').textContent = folder ? '保存先　'+folderLabel : '標準の保存先は「ドキュメント / Koto Editor / 楽譜」です。';
    byId('choose').textContent = folder ? '保存先を変更' : '標準の保存先を設定';
    byId('refresh').hidden = !folder;
    list.replaceChildren();
    if (!folder) return;
    await authorize('read');
    const entries = [];
    const source = folder;
    for await (const handle of source.values()) {
      if (handle.kind === 'file' && /\.json$/i.test(handle.name)) entries.push({handle,file:await handle.getFile()});
    }
    if (source !== folder) return;
    files = entries.sort((a,b) => b.file.lastModified-a.file.lastModified);
    display();
  }
  byId('library').onclick = () => {
    byId('filter').value = '';
    dialog.showModal();
    refresh().catch(report);
  };
  byId('choose').onclick = () => folder ? choose().then(refresh).catch(report) : setup.showModal();
  byId('refresh').onclick = () => refresh().catch(report);
  byId('filter').oninput = display;
  byId('store-score').onclick = async () => {
    try {
      await ready;
      if (!folder && window.showDirectoryPicker) {
        setup.showModal();
        await new Promise(resolve => setup.addEventListener('close',resolve,{once:true}));
        if (!folder) return;
      }
      await authorize('readwrite');
      const title = STATE.title.trim();
      const name = (title && title !== 'タイトル' ? title : '新しい楽譜').replace(/[\\/:*?"<>|]/g,'_')+'.json';
      let handle;
      try {
        handle = await folder.getFileHandle(name);
        if (!confirm(name+' はすでにあります。上書きしますか？\n別名で保存する場合はキャンセルして楽譜のタイトルを変更してください。')) return;
      } catch (error) {
        if (error.name !== 'NotFoundError') throw error;
        handle = await folder.getFileHandle(name,{create:true});
      }
      const stream = await handle.createWritable();
      await stream.write(JSON.stringify(STATE));
      await stream.close();
      notice.textContent = '保存しました　'+folder.name+' / '+name;
    } catch (error) { report(error); }
  };
  async function openScore(file) {
    try {
      const data = JSON.parse(await file.text());
      const pages = data.pages ?? (data.columns ? [{columns:data.columns}] : []);
      if (!Array.isArray(pages) || !pages.length) throw Error();
      const title = String(data.title ?? file.name.slice(0,-5));
      for (const p of pages) {
        if (!Array.isArray(p.columns) || !p.columns.length) throw Error();
        p.rows ||= p.columns[0].length;
        if (!Number.isInteger(p.rows) || p.rows < 1) throw Error();
        p.beat ??= 4;
        if (![0,3,4,6,8].includes(p.beat) || p.rows > 100) throw Error();
        if (p.meterChanges !== undefined && (!Array.isArray(p.meterChanges) || p.meterChanges.some(m =>
          !Number.isInteger(m.col) || !p.columns[m.col] || !Number.isInteger(m.row) ||
          m.row < 0 || m.row > 100 || ![0,3,4,6,8].includes(m.beat)))) throw Error();
        if (p.extraBars !== undefined && (!Number.isSafeInteger(p.extraBars) || p.extraBars < 0 || p.extraBars > 1000)) throw Error();
        const layout = meterLayout(p);
        for (const [index,col] of p.columns.entries()) {
          if (!Array.isArray(col) || !col.length || (data.meterMode !== 'A' && col.length !== layout.columns[index].count)) throw Error();
          for (const cell of col) {
            if (!cell || typeof cell !== 'object') throw Error();
            for (const key of ['top','bottom','right','rightTop','rightBottom','lyricTop','lyricBottom']) {
              if (cell[key] != null) cell[key] = String(cell[key]);
            }
          }
        }
        if (data.meterMode === 'A') upgradeFixedGrid(p);
        p.hasTitle ??= p.columns.length <= 6;
        p.pageTitle ??= title;
      }
      const items = data.draggableItems ?? [];
      if (!Array.isArray(items) || items.some(i => !KotoSymbols.some(s => s.id === i.symbolId && s.type === i.type))) throw Error();
      if (!confirm(file.name+' を開きますか？\n現在の編集内容は置き換わります。必要な場合は先に保存してください。')) return;
      Object.assign(STATE,{title,pages,meterMode:'B',draggableItems:items,theme:data.theme || 'standard'});
      cellSelectionStart = cellSelectionEnd = cellClipboard = clipboardItem = null;
      byId('input-title').value = title;
      renderGrid();
      saveStateToHistory();
      dialog.close();
      byId('main-area').scrollTop = 0;
      notice.textContent = '開きました　'+file.name;
    } catch { alert('楽譜を開けません。琴の縦譜エディタで保存した JSON を選択してください。'); }
  }
  byId('btn-load').onclick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => { if (input.files.length) openScore(input.files[0]); };
    input.click();
  };
})();
