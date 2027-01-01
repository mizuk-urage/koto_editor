"use strict";

const meterSizes = {4:16, 3:15, 6:18, 8:16, 0:16};
let pickingBeat = null;
let meterStart = null;

function blankNote() {
  return {lyricTop:'', lyricBottom:'', lyricTopDir:'vertical', lyricBottomDir:'vertical',
    top:'', bottom:'', rightTop:'', rightBottom:'',
    topDir:'vertical', bottomDir:'vertical', rightTopDir:'vertical', rightBottomDir:'vertical'};
}

// Changes are anchored at a column and the number of cells above the boundary.
function meterLayout(page) {
  let beat = page.beat ?? 4;
  const changes = page.meterChanges || [];
  const columns = page.columns.map((_, col) => {
    const initialBeat = beat;
    let start = 0;
    const lines = new Set([0]);
    const marks = changes.filter(m => m.col === col).sort((a,b) => a.row-b.row);
    function boundaries(end) {
      for (let i = start + (beat || 1); i < end; i += beat || 1) lines.add(i);
    }
    for (const mark of marks) {
      boundaries(mark.row);
      lines.add(mark.row);
      start = mark.row;
      beat = mark.beat;
    }
    let count = meterSizes[beat];
    if (start) {
      count = beat ? start + Math.max(1, Math.round((page.rows-start)/beat))*beat
                   : Math.max(page.rows, start+1);
    }
    // Older fixed grids can contain more notes than the new layout permits.
    // Keep extra complete bars on the last column for those scores.
    if (col === page.columns.length-1 && page.extraBars > 0) count += page.extraBars * (beat || 1);
    if (page.rangeLayout === true) count = page.columns[col].length;
    boundaries(count);
    return {count, lines, marks, start, initialBeat};
  });
  return {columns, beat};
}

function resizeScore(page) {
  const layout = meterLayout(page);
  const notes = page.columns.flat();
  let cursor = 0;
  const columns = [];
  for (const {count,start} of layout.columns) {
    if (count < start || count < 1) return false;
    const column = notes.slice(cursor, cursor+count);
    while (column.length < count) column.push(blankNote());
    columns.push(column);
    cursor += count;
  }
  if (notes.slice(cursor).some(n => n.lyricTop || n.lyricBottom || n.top || n.bottom || n.rightTop || n.rightBottom || n.right)) return false;
  page.columns = columns;
  return true;
}

function upgradeFixedGrid(page) {
  if (resizeScore(page)) return;
  const layout = meterLayout(page);
  const capacity = layout.columns.reduce((sum, c) => sum+c.count, 0);
  page.extraBars = Math.ceil((page.columns.flat().length-capacity)/(layout.beat || 1));
  if (!resizeScore(page)) throw Error('Invalid score layout');
}

// Keep a symbol's centre at the same relative position in its musical cell.
// Objects outside the grid (for example title annotations) stay on the page.
function scoreAnchors() {
  const anchors = [];
  document.querySelectorAll('.page').forEach((page, index) => {
    const layer = page.querySelector('.drag-layer').getBoundingClientRect();
    const boxes = Array.from(page.querySelectorAll('.cell'), cell => cell.getBoundingClientRect());
    page.querySelectorAll('.draggable-item').forEach(node => {
      const box = node.getBoundingClientRect();
      const x = box.left + box.width/2, y = box.top + box.height/2;
      const n = boxes.findIndex(b => x >= b.left && x < b.right && y >= b.top && y < b.bottom);
      if (n < 0) return;
      const item = STATE.draggableItems[node.dataset.index];
      const b = boxes[n];
      anchors.push({index, n, item, u:(x-b.left)/b.width, v:(y-b.top)/b.height,
        dx:x-layer.left-item.x, dy:y-layer.top-item.y});
    });
  });
  return anchors;
}

// Positions are measured in the original page before any rows are resized.
function applyRange(page, from, to, beat, anchors) {
  const layout = meterLayout(page);
  const changes = [];
  let previous = page.beat;
  let offset = 0, newOffset = 0;
  page.columns.forEach((cells,col) => {
    const {initialBeat,marks} = layout.columns[col];
    let active = initialBeat;
    const beats = cells.map((_,row) => {
      const mark = marks.find(m => m.row === row);
      if (mark) active = mark.beat;
      return active;
    });
    const length = cells.length;
    const lo = Math.max(0,from-offset), hi = Math.min(length,to-offset);
    const local = anchors.filter(a => a.n >= offset && a.n < offset+length);
    let delta = 0;
    if (lo < hi) {
      const span = hi-lo;
      let size = span;
      if (beat && !beats.slice(lo,hi).every(value => value === beat)) {
        size = lo === 0 && hi === length ? meterSizes[beat] :
          Math.max(1, Math.round(span/beat))*beat;
        // Only unused trailing cells may be removed. Keep occupied bars intact.
        if (size < span && (cells.slice(lo+size,hi).some(n =>
          n.lyricTop || n.lyricBottom || n.top || n.bottom || n.rightTop || n.rightBottom || n.right) ||
          local.some(a => a.n-offset >= lo+size && a.n-offset < hi))) {
          size = Math.ceil(span/beat)*beat;
        }
      }
      delta = size-span;
      if (delta > 0) cells.splice(hi,0,...Array.from({length:delta},blankNote));
      if (delta < 0) cells.splice(hi+delta,-delta);
      beats.splice(lo,span,...Array(size).fill(beat));
    }
    for (const a of local) {
      const row = a.n-offset;
      a.target = newOffset+row+(row >= hi ? delta : 0);
    }
    beats.forEach((value,row) => {
      if (value !== previous) changes.push({col,row,beat:value});
      previous = value;
    });
    offset += length;
    newOffset += cells.length;
  });
  page.meterChanges = changes;
  page.rangeLayout = true;
  delete page.extraBars;
}

function updateMeter(start,end,beat) {
  const anchors = scoreAnchors().filter(a => a.index >= start.page && a.index <= end.page);
  for (let i=start.page; i<=end.page; i++) {
    const page = STATE.pages[i];
    const from = i === start.page ? start.offset : 0;
    const to = i === end.page ? end.offset : Infinity;
    applyRange(page,from,to,beat,anchors.filter(a => a.index === i));
  }
  cellSelectionStart = cellSelectionEnd = null;
  renderGrid();
  const elements = document.querySelectorAll('.page');
  for (const a of anchors) {
    const page = elements[a.index];
    const b = page.querySelectorAll('.cell')[a.target].getBoundingClientRect();
    const layer = page.querySelector('.drag-layer').getBoundingClientRect();
    a.item.x = b.left + a.u*b.width - layer.left - a.dx;
    a.item.y = b.top + a.v*b.height - layer.top - a.dy;
  }
  if (anchors.length) renderDraggableItems();
  saveStateToHistory();
}

function chooseMeter(beat) {
  meterStart = null;
  document.querySelectorAll('.meter-start').forEach(el => el.classList.remove('meter-start'));
  document.getElementById('meter-step').textContent = '① 始点を選択';
  pickingBeat = beat;
  document.body.classList.toggle('picking-meter', beat !== null);
  document.querySelectorAll('#meter-buttons button').forEach(btn => {
    btn.setAttribute('aria-pressed', String(beat === Number(btn.dataset.beat)));
  });
  document.querySelectorAll('#page-buttons button, .inherit-page').forEach(btn => {
    btn.disabled = beat !== null;
  });
  document.getElementById('meter-tip').hidden = beat === null;
}

function meterLine(row, layout) {
  if (!layout.lines.has(row)) return '';
  const mark = layout.marks.find(m => m.row === row);
  const title = mark ? '変更点：'+(mark.beat ? mark.beat+'拍子' : '無拍子') : '拍子変更の境界を選択';
  return '<button type="button" aria-label="'+title+'" title="'+title+'" class="meter-line'+(mark ? ' marked' : '')+'"></button>';
}

function addScorePage(index, beat) {
  if (pickingBeat !== null) return;
  const rows = meterSizes[beat];
  const page = {hasTitle:false, pageTitle:'タイトル', beat, rows,
    columns:Array.from({length:8}, () => Array.from({length:rows},blankNote))};
  STATE.pages.splice(index,0,page);
  for (const item of STATE.draggableItems) {
    if (item.pageIndex >= index) item.pageIndex++;
  }
  cellSelectionStart = cellSelectionEnd = null;
  saveStateToHistory();
  renderGrid();
  document.querySelectorAll('.page')[index].scrollIntoView({block:'start'});
}

function initPageButtons() {
  document.querySelectorAll('#page-buttons button').forEach(button => {
    button.onclick = () => addScorePage(STATE.pages.length, Number(button.dataset.beat));
  });
  document.getElementById('pages-container').addEventListener('click', event => {
    const add = event.target.closest('.inherit-page');
    if (!add || pickingBeat !== null) return;
    const index = Number(add.dataset.index);
    addScorePage(index+1,meterLayout(STATE.pages[index]).beat);
  });
}

function initMeter() {
  const buttons = document.getElementById('meter-buttons');
  for (const beat of [4,3,6,8,0]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.beat = beat;
    button.textContent = beat ? beat+'拍子' : '無拍子';
    button.onclick = () => chooseMeter(pickingBeat === beat ? null : beat);
    buttons.append(button);
  }
  document.getElementById('meter-cancel').onclick = () => chooseMeter(null);
  document.getElementById('pages-container').addEventListener('click', event => {
    if (pickingBeat === null || !event.target.closest('.meter-line')) return;
    const line = event.target.closest('.meter-line');
    const data = line.closest('.cell').dataset;
    const page = Number(data.page);
    const offset = STATE.pages[page].columns.slice(0,Number(data.col))
      .reduce((sum,c) => sum+c.length,Number(data.cell)) + Number(line.classList.contains('meter-bottom'));
    if (!meterStart) {
      meterStart = {page,offset};
      line.classList.add('meter-start');
      document.getElementById('meter-step').textContent = '② 終点を選択';
      return;
    }
    const start = meterStart, beat = pickingBeat;
    if (page < start.page || (page === start.page && offset <= start.offset) ||
        (page === start.page+1 && offset === 0 && start.offset === STATE.pages[start.page].columns.flat().length)) {
      document.getElementById('meter-step').textContent = '始点より後の線を選択';
      return;
    }
    chooseMeter(null);
    updateMeter(start,{page,offset},beat);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pickingBeat !== null) chooseMeter(null);
  });
  chooseMeter(null);
}
