// script.js

const STATE = {
  meterMode: 'B',
  title: "タイトル",
  theme: "standard",
  pages: [
    {
      hasTitle: true,
      beat: 4,
      rows: 16,
      columns: Array(6).fill(null).map(() => 
        Array(16).fill(null).map(() => ({ 
          top: "", bottom: "", rightTop: "", rightBottom: "",
          topDir: "vertical", bottomDir: "vertical", rightTopDir: "vertical", rightBottomDir: "vertical"
        }))
      )
    }
  ],
  draggableItems: []
};

let historyStack = [];
function saveStateToHistory() {
  const snapshot = JSON.stringify(STATE);
  if (historyStack.length && JSON.stringify(historyStack.at(-1)) === snapshot) return;
  historyStack.push(JSON.parse(snapshot));
  if (historyStack.length > 50) historyStack.shift();
  try {
    localStorage.setItem('koto_state', snapshot);
  } catch(e){}
}

function loadStateFromLocal() {
  try {
    const saved = localStorage.getItem('koto_state');
    if (saved) {
      const loaded = JSON.parse(saved);
      if (loaded.pages) {
        loaded.pages.forEach(p => {
          if (p.beat === undefined) p.beat = 4;
          if (!p.rows) p.rows = p.columns[0].length || 16;
          if (p.hasTitle === undefined) {
             p.hasTitle = (p.columns.length <= 6);
          }
          if (p.pageTitle === undefined && loaded.title) {
             p.pageTitle = loaded.title;
          }
        });
      }
      if (loaded.meterMode === 'A') loaded.pages.forEach(upgradeFixedGrid);
      Object.assign(STATE, loaded, {meterMode:'B'});
    }
  } catch(e){}
}

loadStateFromLocal();
saveStateToHistory(); // 初期状態を履歴に

// ==========================
// 1. マス目の描画とクリック編集
// ==========================

function escapeScore(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function formatText(text, dir) {
  if (!text) return "";
  
  // スペース（半角・全角）で分割して改行にする
  const lines = text.split(/[\s　]+/);
  
  function getVisualLength(str) {
    let visualLength = 0;
    let inBracket = false;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '[' || str[i] === '(') { inBracket = true; }
      else if (str[i] === ']' || str[i] === ')') { inBracket = false; }
      else { visualLength++; }
    }
    return visualLength;
  }

  // 空白を除去したテキスト全体の文字数（総音符数）
  const cleanText = text.replace(/[\s　]+/g, '');
  const totalVisualLength = getVisualLength(cleanText);

  const htmlLines = lines.map(line => {
    return escapeScore(line)
      .replace(/\[(.*?)\]/g, '<span class="circled-text">$1</span>')
      .replace(/\((.*?)\)/g, '<span class="circled-text">$1</span>');
  });
  const htmlText = htmlLines.join('<br>');

  let widthRatio = 1.0;
  let heightRatio = 1.0;

  if (dir === 'horizontal') {
    // 横書きの場合：
    // テキストの流れ方向（横）の比率は文字数合計に基づき、
    // 改行による縦幅の縮小率は行数に基づく
    if (totalVisualLength > 1) {
      widthRatio = Math.max(0.3, 1.2 / totalVisualLength);
    }
    if (lines.length > 1) {
      heightRatio = Math.max(0.3, 1.0 / lines.length);
    }
  } else {
    // 縦書きの場合：
    // テキストの流れ方向（縦）の比率は文字数合計に基づき、
    // 改行（横並び）による横幅の縮小率は列数（行数）に基づく
    if (totalVisualLength > 1) {
      heightRatio = Math.max(0.3, 1.2 / totalVisualLength);
    }
    if (lines.length > 1) {
      widthRatio = Math.max(0.3, 1.0 / lines.length);
    }
  }

  const hasScale = (widthRatio !== 1.0 || heightRatio !== 1.0);
  const styleStr = hasScale 
    ? `transform: scale(${widthRatio.toFixed(2)}, ${heightRatio.toFixed(2)}); line-height:1.1; text-align:center; display:inline-block;`
    : `line-height:1.1; text-align:center; display:inline-block;`;

  return `<div style="position: absolute; top:0; left:0; width:100%; height:100%; display:flex; justify-content:center; align-items:center;"><span class="note-text-inner" style="${styleStr}">${htmlText}</span></div>`;
}

function renderGrid() {
  const container = document.getElementById("pages-container");
  chooseMeter(null);
  container.innerHTML = "";
  
  STATE.pages.forEach((pageData, pageIndex) => {
    const pageEl = document.createElement("div");
    pageEl.className = "page";
    pageEl.dataset.pageIndex = pageIndex;
    
    const hasTitle = pageData.hasTitle === true;
    const titleContent = hasTitle ? (pageData.pageTitle !== undefined ? pageData.pageTitle : "タイトル") : "";
    const titleId = hasTitle ? `id="title-container-${pageIndex}"` : "";
    const titleHtml = `<div class="title-col title-col-edit" data-page-index="${pageIndex}" ${titleId}>${escapeScore(titleContent)}</div>`;
    
    // 楽譜列の構築
    const layoutData = meterLayout(pageData);
    let colsHtml = '';
    pageData.columns.forEach((colData, colIndex) => {
      const layout = layoutData.columns[colIndex];
      let cellsHtml = '';
      colData.forEach((cellData, cellIndex) => {
        if (cellData.right !== undefined) {
          cellData.rightTop = cellData.right;
          delete cellData.right;
        }
        ['topDir', 'bottomDir', 'rightTopDir', 'rightBottomDir'].forEach(d => {
          if (!cellData[d]) cellData[d] = 'vertical';
        });

        const topClass = cellData.topDir === 'horizontal' ? 'dir-horizontal' : 'dir-vertical';
        const bottomClass = cellData.bottomDir === 'horizontal' ? 'dir-horizontal' : 'dir-vertical';
        const rightTopClass = cellData.rightTopDir === 'horizontal' ? 'dir-horizontal' : 'dir-vertical';
        const rightBottomClass = cellData.rightBottomDir === 'horizontal' ? 'dir-horizontal' : 'dir-vertical';

        const cellStyle = cellIndex + 1 < colData.length && layout.lines.has(cellIndex+1) &&
          (layout.marks.some(m => m.row === cellIndex+1) ||
           (layout.marks.filter(m => m.row <= cellIndex).at(-1)?.beat ?? layout.initialBeat))
          ? 'border-bottom: 3px double #000;' : '';

        cellsHtml += `
          <div class="cell" style="${cellStyle}" data-page="${pageIndex}" data-col="${colIndex}" data-cell="${cellIndex}">
            ${meterLine(cellIndex,layout)}
            ${cellIndex === colData.length-1 ? '<button type="button" class="meter-line meter-bottom" title="列末" aria-label="列末"></button>' : ''}
            <div class="cell-content">
              <div class="left-half">
                <div class="note-part ${topClass}" data-page="${pageIndex}" data-col="${colIndex}" data-cell="${cellIndex}" data-part="top">${formatText(cellData.top, cellData.topDir)}</div>
                <div class="note-part ${bottomClass}" data-page="${pageIndex}" data-col="${colIndex}" data-cell="${cellIndex}" data-part="bottom">${formatText(cellData.bottom, cellData.bottomDir)}</div>
              </div>
              <div class="right-half">
                <div class="note-part ${rightTopClass}" data-page="${pageIndex}" data-col="${colIndex}" data-cell="${cellIndex}" data-part="rightTop">${formatText(cellData.rightTop, cellData.rightTopDir)}</div>
                <div class="note-part ${rightBottomClass}" data-page="${pageIndex}" data-col="${colIndex}" data-cell="${cellIndex}" data-part="rightBottom">${formatText(cellData.rightBottom, cellData.rightBottomDir)}</div>
              </div>
            </div>
          </div>
        `;
      });
      colsHtml += `<div class="col">${cellsHtml}</div>`;
    });

    const deleteHtml = STATE.pages.length === 1 && pageIndex === 0 
      ? '' 
      : `<button class="btn-delete-page" onclick="deletePage(${pageIndex})">削除</button>`;

    const toggleTitleClass = hasTitle ? "btn-toggle-page-title is-shown" : "btn-toggle-page-title is-hidden";
    const toggleTitleText = hasTitle ? "タイトルを隠す" : "タイトルを追加";
    const toggleTitleHtml = `<button class="${toggleTitleClass}" onclick="togglePageTitle(${pageIndex})">${toggleTitleText}</button>`;

    const containerClass = hasTitle ? "score-container has-title" : "score-container no-title";

    pageEl.innerHTML = `
      <div class="${containerClass}">
        <div class="page-number">- ${pageIndex + 1} -</div>
        <button class="inherit-page" data-index="${pageIndex}">＋ ページを追加</button>
        ${deleteHtml}
        ${toggleTitleHtml}
        ${titleHtml}
        <div class="note-cols">${colsHtml}</div>
        <div class="drag-layer" data-page-index="${pageIndex}"></div>
      </div>
    `;

    container.appendChild(pageEl);

    // タイトルクリックイベント
    if (hasTitle) {
      const titleContainer = pageEl.querySelector(`#title-container-${pageIndex}`);
      if (titleContainer) {
        titleContainer.addEventListener('click', () => {
          if (titleContainer.querySelector('input')) return;
          const current = pageData.pageTitle !== undefined ? pageData.pageTitle : "タイトル";
          titleContainer.innerHTML = '';
          const input = document.createElement('input');
          input.type = 'text';
          input.value = current;
          input.className = 'edit-input';
          input.style.writingMode = 'horizontal-tb';
          titleContainer.appendChild(input);
          input.focus();
          input.addEventListener('blur', () => {
            pageData.pageTitle = input.value;
            saveStateToHistory();
            renderGrid();
            renderDraggableItems();
          });
          input.addEventListener('keydown', (ev) => {
            if (ev.isComposing || ev.keyCode === 229) return;
            if (ev.key === 'Escape') input.value = current;
            if (ev.key === 'Enter' || ev.key === 'Escape') input.blur();
          });
        });
      }
    }
  });

  renderDraggableItems();
  updateCellSelectionUI();
}

// ==========================
// 1.5 範囲選択（Excel風）とコピペ（最小単位対応）
// ==========================
let isSelectingCells = false;
let cellSelectionStart = null;
let cellSelectionEnd = null;
let cellClipboard = null;

function getSelectedCellRange() {
  if (!cellSelectionStart || !cellSelectionEnd) return null;
  if (cellSelectionStart.page !== cellSelectionEnd.page) return null; 

  const minX = Math.min(cellSelectionStart.x, cellSelectionEnd.x);
  const maxX = Math.max(cellSelectionStart.x, cellSelectionEnd.x);
  const minY = Math.min(cellSelectionStart.y, cellSelectionEnd.y);
  const maxY = Math.max(cellSelectionStart.y, cellSelectionEnd.y);

  return { page: cellSelectionStart.page, minX, maxX, minY, maxY };
}

function updateCellSelectionUI() {
  document.querySelectorAll('.note-part.selected-part').forEach(el => el.classList.remove('selected-part'));
  const range = getSelectedCellRange();
  if (!range) return;

  for (let x = range.minX; x <= range.maxX; x++) {
    for (let y = range.minY; y <= range.maxY; y++) {
      const col = Math.floor(x / 2);
      const isLeft = (x % 2 === 1);
      const cellIdx = Math.floor(y / 2);
      const isBottom = (y % 2 === 1);
      const part = isLeft 
        ? (isBottom ? 'bottom' : 'top') 
        : (isBottom ? 'rightBottom' : 'rightTop');
        
      const partEl = document.querySelector(`.note-part[data-page="${range.page}"][data-col="${col}"][data-cell="${cellIdx}"][data-part="${part}"]`);
      if (partEl) partEl.classList.add('selected-part');
    }
  }
}

document.getElementById('pages-container').addEventListener('mousedown', (e) => {
  if (e.target.tagName.toLowerCase() === 'input' || e.target.tagName.toLowerCase() === 'textarea' || e.target.tagName.toLowerCase() === 'button') return;
  const partEl = e.target.closest('.note-part');
  if (!partEl) return;
  
  isSelectingCells = true;
  const page = parseInt(partEl.dataset.page, 10);
  const col = parseInt(partEl.dataset.col, 10);
  const cellIdx = parseInt(partEl.dataset.cell, 10);
  const part = partEl.dataset.part;
  
  const isLeft = (part === 'top' || part === 'bottom');
  const isBottom = (part === 'bottom' || part === 'rightBottom');
  const x = col * 2 + (isLeft ? 1 : 0);
  const y = cellIdx * 2 + (isBottom ? 1 : 0);
  
  cellSelectionStart = { page, x, y };
  cellSelectionEnd = { page, x, y };
  updateCellSelectionUI();
});

document.addEventListener('mousemove', (e) => {
  if (!isSelectingCells) return;
  const partEl = e.target.closest('.note-part');
  if (partEl) {
    const page = parseInt(partEl.dataset.page, 10);
    const col = parseInt(partEl.dataset.col, 10);
    const cellIdx = parseInt(partEl.dataset.cell, 10);
    const part = partEl.dataset.part;
    
    if (page === cellSelectionStart.page) {
      const isLeft = (part === 'top' || part === 'bottom');
      const isBottom = (part === 'bottom' || part === 'rightBottom');
      const x = col * 2 + (isLeft ? 1 : 0);
      const y = cellIdx * 2 + (isBottom ? 1 : 0);
      
      cellSelectionEnd = { page, x, y };
      updateCellSelectionUI();
    }
  }
});

document.addEventListener('mouseup', () => {
  isSelectingCells = false;
});

function copyCellsToClipboard() {
  const range = getSelectedCellRange();
  if (!range) return;
  const pageData = STATE.pages[range.page];
  cellClipboard = [];
  
  for (let x = range.minX; x <= range.maxX; x++) {
    const colData = [];
    const col = Math.floor(x / 2);
    const isLeft = (x % 2 === 1);
    
    for (let y = range.minY; y <= range.maxY; y++) {
      const cellIdx = Math.floor(y / 2);
      const isBottom = (y % 2 === 1);
      const part = isLeft 
        ? (isBottom ? 'bottom' : 'top') 
        : (isBottom ? 'rightBottom' : 'rightTop');
        
      const cellData = pageData.columns[col][cellIdx] || {};
      colData.push({
        text: cellData[part] || "",
        dir: cellData[part + 'Dir'] || "vertical"
      });
    }
    cellClipboard.push(colData);
  }
}

function pasteCellsFromClipboard() {
  if (!cellClipboard || cellClipboard.length === 0) return;
  const range = getSelectedCellRange();
  if (!range) return;

  const startX = range.minX;
  const startY = range.minY;
  const pageIdx = range.page;
  const pageData = STATE.pages[pageIdx];

  for (let cx = 0; cx < cellClipboard.length; cx++) {
    const targetX = startX + cx;
    const col = Math.floor(targetX / 2);
    const isLeft = (targetX % 2 === 1);
    
    if (col >= pageData.columns.length) break;
    
    for (let cy = 0; cy < cellClipboard[cx].length; cy++) {
      const targetY = startY + cy;
      const cellIdx = Math.floor(targetY / 2);
      const isBottom = (targetY % 2 === 1);
      
      if (cellIdx >= pageData.columns[col].length) break;
      
      const part = isLeft 
        ? (isBottom ? 'bottom' : 'top') 
        : (isBottom ? 'rightBottom' : 'rightTop');
        
      pageData.columns[col][cellIdx][part] = cellClipboard[cx][cy].text;
      pageData.columns[col][cellIdx][part + 'Dir'] = cellClipboard[cx][cy].dir;
    }
  }

  saveStateToHistory();
  renderGrid();
}

function deleteSelectedCells() {
  const range = getSelectedCellRange();
  if (!range) return;
  const pageData = STATE.pages[range.page];
  
  for (let x = range.minX; x <= range.maxX; x++) {
    const col = Math.floor(x / 2);
    const isLeft = (x % 2 === 1);
    
    for (let y = range.minY; y <= range.maxY; y++) {
      const cellIdx = Math.floor(y / 2);
      const isBottom = (y % 2 === 1);
      const part = isLeft 
        ? (isBottom ? 'bottom' : 'top') 
        : (isBottom ? 'rightBottom' : 'rightTop');
        
      if (!pageData.columns[col][cellIdx]) continue;
      pageData.columns[col][cellIdx][part] = "";
      pageData.columns[col][cellIdx][part + 'Dir'] = "vertical";
    }
  }
  saveStateToHistory();
  renderGrid();
}

function triggerCellEdit(target, initialValue) {
  if (!target) return;
  if (target.querySelector('input')) return;

  const page = target.dataset.page;
  const col = target.dataset.col;
  const cell = target.dataset.cell;
  const part = target.dataset.part;
  const cellData = STATE.pages[page].columns[col][cell];
  
  const currentText = initialValue !== undefined ? initialValue : (cellData[part] || "");
  const currentDir = cellData[part + 'Dir'] || 'vertical';

  const input = document.createElement('input');
  input.type = 'text';
  input.value = currentText;
  input.className = 'edit-input';
  
  const toggleBtn = document.createElement('button');
  toggleBtn.className = 'dir-toggle-btn';
  toggleBtn.innerText = currentDir === 'vertical' ? '縦▼' : '横▶';
  toggleBtn.type = 'button';
  
  toggleBtn.onmousedown = (ev) => {
    ev.preventDefault();
    const newDir = cellData[part + 'Dir'] === 'vertical' ? 'horizontal' : 'vertical';
    cellData[part + 'Dir'] = newDir;
    toggleBtn.innerText = newDir === 'vertical' ? '縦▼' : '横▶';
  };

  target.innerHTML = '';
  target.appendChild(toggleBtn);
  target.appendChild(input);
  input.focus();
  
  if (initialValue === undefined) {
    input.setSelectionRange(input.value.length, input.value.length);
  }
  
  input.addEventListener('blur', () => {
    cellData[part] = input.value;
    saveStateToHistory();
    renderGrid();
  });
  input.addEventListener('keydown', (ev) => {
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.key === 'Escape') {
      input.value = cellData[part] || '';
      cellData[part + 'Dir'] = currentDir;
      input.blur();
      return;
    }
    if (ev.key === 'Enter') {
      const pageNum = parseInt(page, 10);
      const colNum = parseInt(col, 10);
      const cellNum = parseInt(cell, 10);
      const isLeft = (part === 'top' || part === 'bottom');
      const isBottom = (part === 'bottom' || part === 'rightBottom');
      const x = colNum * 2 + (isLeft ? 1 : 0);
      const y = cellNum * 2 + (isBottom ? 1 : 0);

      const pageData = STATE.pages[pageNum];
      const rows = pageData.columns[colNum].length;
      const cols = pageData.columns.length;

      let nextX = x;
      let nextY = y + 1;
      if (nextY >= rows * 2) {
        nextY = 0;
        nextX = x + 1;
      }

      if (nextX < cols * 2) {
        cellSelectionStart = { page: pageNum, x: nextX, y: nextY };
        cellSelectionEnd = { page: pageNum, x: nextX, y: nextY };
      }
      input.blur();
    }
  });
}

document.getElementById('pages-container').addEventListener('dblclick', (e) => {
  const target = e.target.closest('.note-part');
  if (target) {
    triggerCellEdit(target);
  }
});

// ==========================
// 2. ドラッグ＆ドロップ機能
// ==========================
let draggingObj = null; 
let offset = { x: 0, y: 0 }; 
let resizingObj = null; 
let resizingXYObj = null;
let fontResizingObj = null;
let clipboardItem = null;

window.togglePageTitle = function(pageIndex) {
  const pageData = STATE.pages[pageIndex];
  pageData.hasTitle = !pageData.hasTitle;
  const targetCols = pageData.hasTitle ? 6 : 8;
  
  if (pageData.columns.length > targetCols) {
    if (pageData.columns.slice(targetCols).flat().some(n => n.top || n.bottom || n.rightTop || n.rightBottom)) {
      pageData.hasTitle = false;
      alert('左端の2列に入力があるためタイトルを追加できません。');
      return;
    }
    pageData.meterChanges = pageData.meterChanges?.filter(m => m.col < targetCols);
    pageData.columns = pageData.columns.slice(0, targetCols);
  } else if (pageData.columns.length < targetCols) {
    while (pageData.columns.length < targetCols) {
      pageData.columns.push(Array(pageData.rows || 16).fill(null).map(() => ({ 
        top: "", bottom: "", rightTop: "", rightBottom: "",
        topDir: "vertical", bottomDir: "vertical", rightTopDir: "vertical", rightBottomDir: "vertical"
      })));
    }
  }
  resizeScore(pageData);
  saveStateToHistory();
  renderGrid();
};

window.deletePage = function(pageIndex) {
  if (confirm("本当にこのページを削除しますか？\n（この操作は元に戻せません）")) {
    STATE.pages.splice(pageIndex, 1);
    STATE.draggableItems = STATE.draggableItems.filter(item => item.pageIndex !== pageIndex);
    STATE.draggableItems.forEach(item => {
      if (item.pageIndex > pageIndex) item.pageIndex--;
    });
    saveStateToHistory();
    renderGrid();
  }
};

function removeItem(index) {
  STATE.draggableItems.splice(index, 1);
  saveStateToHistory();
  renderDraggableItems();
}

function selectItem(el) {
  cellSelectionStart = cellSelectionEnd = null;
  updateCellSelectionUI();
  document.querySelector('.draggable-item.selected')?.classList.remove('selected');
  el.classList.add('selected');
  const item = STATE.draggableItems[el.dataset.index];
  if (item.type === 'text') {
    document.getElementById('text-color').value = item.color || '#000000';
    document.getElementById('text-bold').checked = item.fontWeight === 'bold';
    document.getElementById('text-size').value = item.fontSize || 16;
  }
}

function insertItem(item, edit = false) {
  STATE.draggableItems.push(item);
  saveStateToHistory();
  renderDraggableItems();
  const el = document.querySelector('.draggable-item[data-index="' + (STATE.draggableItems.length - 1) + '"]');
  if (!el) return;
  selectItem(el);
  el.scrollIntoView({block:'nearest', inline:'nearest'});
  if (edit) el.querySelector('textarea')?.select();
}

document.addEventListener('keydown', (e) => {
  if (pickingBeat !== null || document.querySelector('dialog[open]')) return;
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Escape' && e.target.closest('.draggable-item, #text-style-panel')) {
    e.target.blur();
    return;
  }
  if (e.target.tagName.toLowerCase() === 'input' || e.target.tagName.toLowerCase() === 'textarea') return;
  
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    e.preventDefault();
    if (historyStack.length > 1) {
      historyStack.pop(); 
      Object.assign(STATE, JSON.parse(JSON.stringify(historyStack[historyStack.length - 1])));
      try { localStorage.setItem('koto_state', JSON.stringify(STATE)); } catch(e){}
      document.getElementById('input-title').value = STATE.title;
      renderGrid();
    }
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
    const selectedNode = document.querySelector('.draggable-item.selected');
    if (selectedNode) {
      const idx = parseInt(selectedNode.dataset.index, 10);
      clipboardItem = JSON.parse(JSON.stringify(STATE.draggableItems[idx]));
      cellClipboard = null;
    } else if (cellSelectionStart && cellSelectionEnd) {
      copyCellsToClipboard();
      clipboardItem = null;
    }
  }
  
  if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
    if (clipboardItem) {
      const newItem = JSON.parse(JSON.stringify(clipboardItem));
      newItem.x += 20;
      newItem.y += 20;
      insertItem(newItem);
    } else if (cellClipboard && cellSelectionStart) {
      pasteCellsFromClipboard();
    }
  }

  if (e.key === 'Delete' || e.key === 'Backspace') {
     const selectedNode = document.querySelector('.draggable-item.selected');
     if (selectedNode) {
        e.preventDefault();
        if (!e.repeat) removeItem(Number(selectedNode.dataset.index));
     } else if (cellSelectionStart && cellSelectionEnd) {
        e.preventDefault();
        deleteSelectedCells();
     }
  }

  // Enterキーでの選択マス移動（下）
  if (e.key === 'Enter') {
     const selectedNode = document.querySelector('.draggable-item.selected');
     if (!selectedNode && cellSelectionStart && cellSelectionEnd && 
         cellSelectionStart.x === cellSelectionEnd.x && cellSelectionStart.y === cellSelectionEnd.y) {
        e.preventDefault();
        const page = cellSelectionStart.page;
        const pageData = STATE.pages[page];
        const rows = pageData.columns[Math.floor(cellSelectionStart.x/2)].length;
        const cols = pageData.columns.length;
        
        let nextX = cellSelectionStart.x;
        let nextY = cellSelectionStart.y + 1;
        if (nextY >= rows * 2) {
          nextY = 0;
          nextX = cellSelectionStart.x + 1;
        }
        
        if (nextX < cols * 2) {
          cellSelectionStart = { page, x: nextX, y: nextY };
          cellSelectionEnd = { page, x: nextX, y: nextY };
          updateCellSelectionUI();
        }
     }
  }

  // F2キーでの編集開始
  if (e.key === 'F2') {
     const selectedNode = document.querySelector('.draggable-item.selected');
     if (!selectedNode && cellSelectionStart && cellSelectionEnd && 
         cellSelectionStart.x === cellSelectionEnd.x && cellSelectionStart.y === cellSelectionEnd.y) {
        e.preventDefault();
        const col = Math.floor(cellSelectionStart.x / 2);
        const isLeft = (cellSelectionStart.x % 2 === 1);
        const cellIdx = Math.floor(cellSelectionStart.y / 2);
        const isBottom = (cellSelectionStart.y % 2 === 1);
        const part = isLeft 
          ? (isBottom ? 'bottom' : 'top') 
          : (isBottom ? 'rightBottom' : 'rightTop');
        
        const partEl = document.querySelector(`.note-part[data-page="${cellSelectionStart.page}"][data-col="${col}"][data-cell="${cellIdx}"][data-part="${part}"]`);
        if (partEl) {
           triggerCellEdit(partEl);
        }
     }
  }

  // 直接入力（タイピング）での編集開始
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
     const selectedNode = document.querySelector('.draggable-item.selected');
     if (!selectedNode && cellSelectionStart && cellSelectionEnd && 
         cellSelectionStart.x === cellSelectionEnd.x && cellSelectionStart.y === cellSelectionEnd.y) {
        const col = Math.floor(cellSelectionStart.x / 2);
        const isLeft = (cellSelectionStart.x % 2 === 1);
        const cellIdx = Math.floor(cellSelectionStart.y / 2);
        const isBottom = (cellSelectionStart.y % 2 === 1);
        const part = isLeft 
          ? (isBottom ? 'bottom' : 'top') 
          : (isBottom ? 'rightBottom' : 'rightTop');
        
        const partEl = document.querySelector(`.note-part[data-page="${cellSelectionStart.page}"][data-col="${col}"][data-cell="${cellIdx}"][data-part="${part}"]`);
        if (partEl) {
           e.preventDefault();
           triggerCellEdit(partEl, e.key);
        }
     }
  }

  // ナッジ（微調整）機能 ＆ 矢印キーでの選択マス移動
  const selectedNode = document.querySelector('.draggable-item.selected');
  if (selectedNode && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    const idx = parseInt(selectedNode.dataset.index, 10);
    const item = STATE.draggableItems[idx];
    const amount = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowUp') item.y -= amount;
    if (e.key === 'ArrowDown') item.y += amount;
    if (e.key === 'ArrowLeft') item.x -= amount;
    if (e.key === 'ArrowRight') item.x += amount;
    selectedNode.style.left = item.x + 'px';
    selectedNode.style.top = item.y + 'px';
    saveStateToHistory();
  } else if (!selectedNode && cellSelectionStart && cellSelectionEnd && 
             cellSelectionStart.x === cellSelectionEnd.x && cellSelectionStart.y === cellSelectionEnd.y) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const page = cellSelectionStart.page;
      const pageData = STATE.pages[page];
      const rows = pageData.columns[Math.floor(cellSelectionStart.x/2)].length;
      const cols = pageData.columns.length;
      
      let x = cellSelectionStart.x;
      let y = cellSelectionStart.y;
      
      if (e.key === 'ArrowUp') {
        if (y > 0) y--;
      } else if (e.key === 'ArrowDown') {
        if (y < rows * 2 - 1) y++;
      } else if (e.key === 'ArrowLeft') {
        if (x < cols * 2 - 1) x++;
      } else if (e.key === 'ArrowRight') {
        if (x > 0) x--;
      }
      
      y = Math.min(y,pageData.columns[Math.floor(x/2)].length*2-1);
      cellSelectionStart = { page, x, y };
      cellSelectionEnd = { page, x, y };
      updateCellSelectionUI();
    }
  }
});

function renderDraggableItems() {
  // 各ページのdrag-layerをクリア
  document.querySelectorAll('.drag-layer').forEach(layer => {
    layer.innerHTML = '';
  });
  
  STATE.draggableItems.forEach((item, index) => {
    const pageIndex = item.pageIndex || 0;
    const dragLayer = document.querySelector(`.drag-layer[data-page-index="${pageIndex}"]`);
    if(!dragLayer) return;

    const el = document.createElement('div');
    el.className = 'draggable-item';
    el.style.left = item.x + 'px';
    el.style.top = item.y + 'px';
    el.dataset.index = index;
    
    const symbolDef = KotoSymbols.find(s => s.id === item.symbolId);

    if (item.type === 'shape' || item.type === 'shape-with-text' || item.type === 'shape-fixed') {
      if (item.height) el.style.height = item.height + 'px';
      if (item.width) {
        el.style.width = item.width + 'px';
      } else if (symbolDef.resizable) {
        el.style.width = '20px'; 
      }
      el.innerHTML = symbolDef.render();
      
      if (item.type === 'shape-with-text') {
        const input = el.querySelector('.symbol-input');
        if (input) {
          input.value = item.content ?? "1";
          input.addEventListener('input', (e) => {
            item.content = e.target.value;
            saveStateToHistory();
          });
        }
      }

      if (symbolDef.resizable) {
        const handle = document.createElement('div');
        handle.className = 'resize-handle';
        el.appendChild(handle);
      }
      if (symbolDef.resizableXY) {
        const handleXY = document.createElement('div');
        handleXY.className = 'resize-xy-handle';
        el.appendChild(handleXY);
      }
    } 
    else if (item.type === 'text') {
      const ta = document.createElement('textarea');
      ta.className = 'free-text-box';
      ta.value = item.content;
      ta.style.fontSize = (item.fontSize || 16) + 'px';
      ta.style.color = item.color || '#000000';
      ta.style.fontWeight = item.fontWeight || 'normal';
      
      ta.addEventListener('input', (e) => {
        item.content = e.target.value;
        saveStateToHistory();
      });
      el.appendChild(ta);

      const fontHandle = document.createElement('div');
      fontHandle.className = 'resize-font-handle';
      el.appendChild(fontHandle);

      const dragHandle = document.createElement('div');
      dragHandle.className = 'text-drag-handle';
      dragHandle.innerHTML = '<svg viewBox="0 0 24 24" fill="white" width="10" height="10"><path d="M12 2L15 5H13V11H19V9L22 12L19 15V13H13V19H15L12 22L9 19H11V13H5V15L2 12L5 9V11H11V5H9L12 2Z"/></svg>';
      el.appendChild(dragHandle);
    }
    
    const delBtn = document.createElement('div');
    delBtn.className = 'delete-handle';
    delBtn.innerText = '×';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation(); 
      removeItem(index);
    });
    el.appendChild(delBtn);

    el.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('resize-handle')) {
        resizingObj = { el, index, startY: e.clientY, startHeight: item.height || 20 };
        e.stopPropagation();
        return;
      }
      if (e.target.classList.contains('resize-xy-handle')) {
        resizingXYObj = { el, index, startX: e.clientX, startY: e.clientY, startWidth: item.width || symbolDef.defaultWidth || 40, startHeight: item.height || 40 };
        e.stopPropagation();
        return;
      }
      if (e.target.classList.contains('resize-font-handle')) {
        fontResizingObj = { el, index, startY: e.clientY, startSize: item.fontSize || 16 };
        e.stopPropagation();
        return;
      }

      selectItem(el);
      if (e.target.closest('textarea, input, .delete-handle')) {
        e.stopPropagation();
        return;
      }

      const rect = el.getBoundingClientRect();
      offset.x = e.clientX - rect.left;
      offset.y = e.clientY - rect.top;
      
      const snapPoints = [];
      const pageEl = dragLayer.closest('.page');
      const layerRectForSnap = dragLayer.getBoundingClientRect();
      if (pageEl) {
        pageEl.querySelectorAll('.cell-content').forEach(cell => {
          const r = cell.getBoundingClientRect();
          snapPoints.push({ x: r.left + r.width/2 - layerRectForSnap.left, y: r.top + r.height/2 - layerRectForSnap.top });
        });
        pageEl.querySelectorAll('.note-part').forEach(part => {
          const r = part.getBoundingClientRect();
          snapPoints.push({ x: r.left + r.width/2 - layerRectForSnap.left, y: r.top + r.height/2 - layerRectForSnap.top });
        });
      }
      
      draggingObj = { el, index, layer: dragLayer, snapPoints };
      e.stopPropagation();
    });

    el.addEventListener('focusin', () => selectItem(el));
    dragLayer.appendChild(el);
  });
}

document.addEventListener('mousemove', (e) => {
  if (draggingObj) {
    const layerRect = draggingObj.layer.getBoundingClientRect();
    let newX = e.clientX - layerRect.left - offset.x;
    let newY = e.clientY - layerRect.top - offset.y;
    
    if (e.shiftKey && draggingObj.snapPoints && draggingObj.snapPoints.length > 0) {
      const elRect = draggingObj.el.getBoundingClientRect();
      const elCenterX = newX + elRect.width / 2;
      const elCenterY = newY + elRect.height / 2;
      
      let closestDist = Infinity;
      let closestPt = null;
      for (const pt of draggingObj.snapPoints) {
        const dist = Math.hypot(pt.x - elCenterX, pt.y - elCenterY);
        if (dist < closestDist) {
          closestDist = dist;
          closestPt = pt;
        }
      }
      
      if (closestPt && closestDist < 30) {
        newX = closestPt.x - elRect.width / 2;
        newY = closestPt.y - elRect.height / 2;
      }
    }
    
    draggingObj.el.style.left = newX + 'px';
    draggingObj.el.style.top = newY + 'px';
    
    STATE.draggableItems[draggingObj.index].x = newX;
    STATE.draggableItems[draggingObj.index].y = newY;
  }
  
  if (resizingObj) {
    const dy = e.clientY - resizingObj.startY;
    let newHeight = Math.max(20, resizingObj.startHeight + dy); 
    resizingObj.el.style.height = newHeight + 'px';
    STATE.draggableItems[resizingObj.index].height = newHeight;
  }

  if (resizingXYObj) {
    const dx = e.clientX - resizingXYObj.startX;
    const dy = e.clientY - resizingXYObj.startY;
    let newWidth = Math.max(10, resizingXYObj.startWidth + dx);
    let newHeight = Math.max(10, resizingXYObj.startHeight + dy);
    resizingXYObj.el.style.width = newWidth + 'px';
    resizingXYObj.el.style.height = newHeight + 'px';
    STATE.draggableItems[resizingXYObj.index].width = newWidth;
    STATE.draggableItems[resizingXYObj.index].height = newHeight;
  }

  if (fontResizingObj) {
    const dy = e.clientY - fontResizingObj.startY;
    let newSize = Math.max(10, fontResizingObj.startSize + dy / 2);
    const ta = fontResizingObj.el.querySelector('textarea');
    document.getElementById('text-size').value = newSize;
    ta.style.fontSize = newSize + 'px';
    STATE.draggableItems[fontResizingObj.index].fontSize = newSize;
  }
});

document.addEventListener('mouseup', () => {
  if (draggingObj || resizingObj || resizingXYObj || fontResizingObj) {
    saveStateToHistory();
  }
  draggingObj = null;
  resizingObj = null;
  resizingXYObj = null;
  fontResizingObj = null;
});

document.addEventListener('mousedown', (e) => {
  if (!e.target.closest('.draggable-item') && !e.target.closest('.symbol-btn') && !e.target.closest('#text-style-panel')) {
    document.querySelectorAll('.draggable-item').forEach(n => n.classList.remove('selected'));
  }
  if (!e.target.closest('.score-container')) {
    cellSelectionStart = null;
    cellSelectionEnd = null;
    updateCellSelectionUI();
  }
});

// ==========================
// 3. ツールバーと初期化
// ==========================
function initToolbar() {
  const tb = document.getElementById('toolbar-symbols');
  
  KotoSymbols.forEach(sym => {
    const btn = document.createElement('button');
    btn.className = 'symbol-btn';
    
    const preview = document.createElement('div');
    preview.className = 'symbol-preview';
    preview.innerHTML = sym.previewHtml || '';

    const text = document.createElement('span');
    text.innerText = sym.name;

    btn.appendChild(preview);
    btn.appendChild(text);
    
    btn.addEventListener('click', () => {
      // 一番最後のページに追加する
      const targetPage = STATE.pages.length - 1;
      const newItem = {
        type: sym.type,
        symbolId: sym.id,
        pageIndex: targetPage,
        x: 100, 
        y: 100,
        height: sym.defaultHeight ? sym.defaultHeight : ((sym.resizable || sym.resizableXY) ? 50 : undefined), 
        width: sym.resizableXY ? (sym.defaultWidth || 40) : undefined,
        fontSize: sym.type === 'text' ? 16 : undefined,
        content: sym.defaultContent || "1"
      };
      insertItem(newItem, true);
    });
    tb.appendChild(btn);
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    if (confirm("現在の状態をすべてリセットします。\nリセットする前に「保存する (JSON)」からデータを保存することをお勧めします。\n本当にリセットしますか？")) {
      STATE.title = "タイトル";
      STATE.pages = [{
        hasTitle: true,
        pageTitle: "タイトル",
        beat: 4,
        rows: 16,
        columns: Array(6).fill(null).map(() => 
          Array(16).fill(null).map(() => ({ 
            top: "", bottom: "", rightTop: "", rightBottom: "",
            topDir: "vertical", bottomDir: "vertical", rightTopDir: "vertical", rightBottomDir: "vertical"
          }))
        )
      }];
      STATE.draggableItems = [];
      document.getElementById('input-title').value = STATE.title;
      saveStateToHistory();
      renderGrid();
    }
  });

  initPageButtons();
  initMeter();

  document.getElementById('btn-save').addEventListener('click', () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(STATE));
    const a = document.createElement('a');
    a.href = dataStr;
    const baseName = (!STATE.title || STATE.title === "タイトル") ? "新しい楽譜" : STATE.title.replace(/[\\/:*?"<>|]/g, "_");
    a.download = baseName + ".json";
    a.click(); 
  });

  const titleInput = document.getElementById('input-title');
  titleInput.value = STATE.title;
  titleInput.addEventListener('input', (e) => {
    STATE.title = e.target.value;
    saveStateToHistory();
  });

  const size = document.getElementById('text-size');
  size.addEventListener('change', () => {
    const ta = document.querySelector('.draggable-item.selected textarea');
    if (!ta) return;
    const item = STATE.draggableItems[ta.parentElement.dataset.index];
    item.fontSize = Math.max(10, size.valueAsNumber || item.fontSize || 16);
    size.value = item.fontSize;
    ta.style.fontSize = item.fontSize + 'px';
    saveStateToHistory();
  });
  const textColorInput = document.getElementById('text-color');
  const textBoldInput = document.getElementById('text-bold');
  
  textColorInput.addEventListener('input', (e) => {
    const selectedNode = document.querySelector('.draggable-item.selected');
    if (selectedNode) {
      const idx = parseInt(selectedNode.dataset.index, 10);
      if (STATE.draggableItems[idx] && STATE.draggableItems[idx].type === 'text') {
        STATE.draggableItems[idx].color = e.target.value;
        const ta = selectedNode.querySelector('textarea');
        if (ta) ta.style.color = e.target.value;
      }
    }
  });

  textColorInput.addEventListener('change', () => {
    saveStateToHistory();
  });

  textBoldInput.addEventListener('change', (e) => {
    const selectedNode = document.querySelector('.draggable-item.selected');
    if (selectedNode) {
      const idx = parseInt(selectedNode.dataset.index, 10);
      if (STATE.draggableItems[idx] && STATE.draggableItems[idx].type === 'text') {
        STATE.draggableItems[idx].fontWeight = e.target.checked ? 'bold' : 'normal';
        const ta = selectedNode.querySelector('textarea');
        if (ta) ta.style.fontWeight = STATE.draggableItems[idx].fontWeight;
        saveStateToHistory();
      }
    }
  });


}

renderGrid();
initToolbar();
