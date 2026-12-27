const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'three-team-othello-2025-v1';
const ZOOM_LEVELS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 7, 8, 9];
const FLIP_STEP_DURATION = 80;
const DEFAULT_VIDEO_URL = 'movies/attack2026-final.mp4';
const defaults = {
  teams: [
    { name: 'てつゆめ', color: '#ed8c20' },
    { name: 'りょうしば', color: '#278cda' },
    { name: 'とし虫', color: '#39d600' },
  ],
  speed: 300, zoom: 1, activeTeam: 1, guard: false, eraser: false, counts: true, flip: true,
  transparentTeams: [false, false, false], transparentEmpty: false, history: [], cursor: 0,
};
let state = structuredClone(defaults);
let board = Array(CELL_COUNT).fill(0);
let displayBoard = board.slice();
let animationFrame = null;
let noticeTimer;
let focusedIndex = 0;
let videoUrl = DEFAULT_VIDEO_URL;
let videoName = 'デフォルト動画';
let videoReady = false;
let pendingVideoRemoval = false;
let pendingDefaultVideo = false;
let pendingTransparency = [];
let pendingTransparentEmpty = false;
const cells = [];
const video = $('background-video');

function notice(message) {
  $('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').textContent = ''; }, 4500);
}

function validSavedState(value) {
  return value && Array.isArray(value.teams) && value.teams.length === 3 &&
    value.teams.every((team) => typeof team.name === 'string' && team.name.length > 0 && team.name.length <= 20 && /^#[\da-f]{6}$/i.test(team.color)) &&
    Number.isInteger(value.speed) && value.speed >= 50 && value.speed <= 5000 &&
    typeof value.zoom === 'number' && value.zoom >= 1 && value.zoom <= ZOOM_LEVELS[ZOOM_LEVELS.length - 1] &&
    Number.isInteger(value.activeTeam) && value.activeTeam >= 1 && value.activeTeam <= 3 &&
    ['guard', 'eraser', 'counts', 'flip'].every((key) => typeof value[key] === 'boolean') &&
    (value.transparentTeams === undefined || (Array.isArray(value.transparentTeams) &&
      value.transparentTeams.length === 3 && value.transparentTeams.every((item) => typeof item === 'boolean'))) &&
    (value.transparentEmpty === undefined || typeof value.transparentEmpty === 'boolean') &&
    Array.isArray(value.history) && value.history.every((move) => Array.isArray(move) && move.length > 0 &&
      move.every((change) => Number.isInteger(change.index) && change.index >= 0 && change.index < CELL_COUNT &&
        Number.isInteger(change.before) && change.before >= 0 && change.before <= 3 &&
        Number.isInteger(change.after) && change.after >= 0 && change.after <= 3)) &&
    Number.isInteger(value.cursor) && value.cursor >= 0 && value.cursor <= value.history.length;
}

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const parsed = JSON.parse(saved);
    if (!validSavedState(parsed)) throw new Error('Invalid saved game');
    if (parsed.transparentTeams === undefined) parsed.transparentTeams = [...defaults.transparentTeams];
    if (parsed.transparentEmpty === undefined) parsed.transparentEmpty = defaults.transparentEmpty;
    const previousColors = ['#f3a451', '#63a6df', '#70c780'];
    if (parsed.teams.every((team, index) => team.color.toLowerCase() === previousColors[index])) {
      parsed.teams.forEach((team, index) => { team.color = defaults.teams[index].color; });
    }
    state = parsed;
    for (let i = 0; i < state.cursor; i++) applyChanges(board, state.history[i]);
  } catch (error) {
    console.error('保存データを読み込めませんでした:', error);
    notice('保存データを読み込めませんでした。新しい盤面で開始します。');
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('保存できませんでした:', error);
    notice('保存できませんでした。ブラウザの保存容量や設定を確認してください。');
  }
}

function isDark(color) {
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 145;
}

function renderTeams() {
  const container = $('team-buttons');
  container.replaceChildren();
  state.teams.forEach((team, index) => {
    const button = document.createElement('button');
    button.className = `team-button${state.activeTeam === index + 1 && !state.eraser ? ' selected' : ''}`;
    button.style.setProperty('--team-color', team.color);
    button.classList.toggle('light-text', isDark(team.color));
    button.setAttribute('aria-pressed', String(state.activeTeam === index + 1 && !state.eraser));
    const swatch = document.createElement('span');
    swatch.className = 'team-swatch';
    const name = document.createElement('span');
    name.className = 'team-name';
    name.textContent = team.name;
    button.append(swatch, name);
    if (state.counts) {
      const count = document.createElement('span');
      count.className = 'team-count';
      button.append(count);
    }
    button.addEventListener('click', () => {
      state.activeTeam = index + 1;
      state.eraser = false;
      render();
      save();
    });
    container.append(button);
  });
  renderCounts();
}

function renderCounts() {
  const counts = [0, 0, 0, 0];
  for (const cell of displayBoard) counts[cell]++;
  const highestCount = Math.max(...counts.slice(1));
  $('team-buttons').querySelectorAll('.team-button').forEach((button, index) => {
    const isLeader = highestCount > 0 && counts[index + 1] === highestCount;
    const teamName = state.teams[index].name;
    button.querySelector('.team-name').textContent = `${isLeader ? '👑 ' : ''}${teamName}`;
    const count = counts[index + 1].toLocaleString('ja-JP');
    button.setAttribute('aria-label', `${teamName}${isLeader ? '、首位' : ''}${state.counts ? `、${count}枚` : ''}`);
    if (state.counts) {
      button.querySelector('.team-count').textContent = count;
    }
  });
  $('remaining').innerHTML = `${counts[0].toLocaleString('ja-JP')} <small>/ 2,025</small>`;
}

function renderCell(i) {
  const value = displayBoard[i];
  const cell = cells[i];
  cell.className = 'cell';
  if (value) {
    cell.classList.add('occupied');
    cell.classList.toggle('transparent', state.transparentTeams[value - 1]);
    cell.style.setProperty('--cell-color', state.teams[value - 1].color);
    cell.classList.toggle('light-text', isDark(state.teams[value - 1].color));
  } else {
    cell.classList.toggle('transparent', state.transparentEmpty);
    cell.style.removeProperty('--cell-color');
  }
  cell.setAttribute('aria-label', `${i + 1}番、${Math.floor(i / SIZE) + 1}行${i % SIZE + 1}列、${value ? state.teams[value - 1].name : '空き'}`);
}

function render() {
  renderTeams();
  for (let i = 0; i < CELL_COUNT; i++) renderCell(i);
  for (const key of ['guard', 'eraser', 'counts', 'flip']) {
    $(key).setAttribute('aria-pressed', String(state[key]));
    $(key).querySelector('b').textContent = state[key] ? 'ON' : 'OFF';
  }
  $('board').style.setProperty('--zoom', state.zoom);
  $('zoom-value').textContent = `${state.zoom.toFixed(2).replace(/0$/, '')}×`;
  $('zoom-out').disabled = state.zoom <= ZOOM_LEVELS[0];
  $('zoom-in').disabled = state.zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  const historyPosition = $('history-position');
  if (historyPosition) historyPosition.textContent = `${state.cursor} / ${state.history.length} 手`;
  $('undo').disabled = state.cursor === 0;
  renderVideoControls();
}

function renderVideoControls() {
  const canPlay = videoReady || (videoUrl === DEFAULT_VIDEO_URL && !video.hasAttribute('src'));
  $('replay-start').disabled = !canPlay;
  $('play').disabled = !canPlay;
  $('play').innerHTML = video.paused ? '▶ <span>再生</span>' : 'Ⅱ <span>一時停止</span>';
  $('play').title = video.paused ? '動画を再生' : '動画を一時停止';
}

function finishAnimation() {
  if (animationFrame !== null) cancelAnimationFrame(animationFrame);
  animationFrame = null;
  displayBoard = board.slice();
}

function animateMove(changes) {
  const groups = groupFlipsByDistance(changes);
  displayBoard[changes[0].index] = changes[0].after;
  render();
  if (!groups.length) return;
  const start = performance.now();
  let shown = 0;
  function frame(now) {
    const target = Math.min(groups.length, Math.floor((now - start) / FLIP_STEP_DURATION));
    if (target > shown) {
      while (shown < target) {
        for (const change of groups[shown++]) {
          displayBoard[change.index] = change.after;
          renderCell(change.index);
        }
      }
      renderCounts();
    }
    if (shown === groups.length) {
      animationFrame = null;
    } else {
      animationFrame = requestAnimationFrame(frame);
    }
  }
  animationFrame = requestAnimationFrame(frame);
}

function commit(changes) {
  if (!changes.length) return;
  finishAnimation();
  state.history = state.history.slice(0, state.cursor);
  state.history.push(changes);
  applyChanges(board, changes);
  state.cursor++;
  save();
  animateMove(changes);
}

function position(index) {
  $('position').textContent = `No. ${index + 1}  /  ${Math.floor(index / SIZE) + 1}行 ${index % SIZE + 1}列`;
}

function selectCell(index) {
  let changes;
  if (state.eraser) {
    if (!board[index]) return;
    changes = [{ index, before: board[index], after: 0 }];
  } else {
    if (board[index]) {
      notice('このマスは取得済みです。');
      return;
    }
    changes = makeMove(board, index, state.activeTeam, state.flip);
  }
  const action = state.eraser ? '消去' : `${state.teams[state.activeTeam - 1].name}が取得`;
  if (state.guard && !window.confirm(`No. ${index + 1} のマスを${action}しますか？`)) return;
  commit(changes);
}

function createBoard() {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < CELL_COUNT; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.textContent = i + 1;
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = i === 0 ? 0 : -1;
    cell.addEventListener('pointerenter', () => position(i));
    cell.addEventListener('focus', () => position(i));
    cell.addEventListener('click', () => selectCell(i));
    cell.addEventListener('keydown', (event) => {
      let next = i;
      if (event.key === 'ArrowLeft' && i % SIZE > 0) next--;
      else if (event.key === 'ArrowRight' && i % SIZE < SIZE - 1) next++;
      else if (event.key === 'ArrowUp' && i >= SIZE) next -= SIZE;
      else if (event.key === 'ArrowDown' && i < CELL_COUNT - SIZE) next += SIZE;
      else return;
      event.preventDefault();
      cells[focusedIndex].tabIndex = -1;
      focusedIndex = next;
      cells[next].tabIndex = 0;
      cells[next].focus();
    });
    cells.push(cell);
    fragment.append(cell);
  }
  $('board').append(fragment);
  $('board').addEventListener('pointerleave', () => { $('position').textContent = '—'; });
}

for (const key of ['guard', 'eraser', 'counts', 'flip']) {
  $(key).addEventListener('click', () => {
    state[key] = !state[key];
    render();
    save();
  });
}
for (const [id, levels, compare] of [
  ['zoom-out', [...ZOOM_LEVELS].reverse(), (level, zoom) => level < zoom],
  ['zoom-in', ZOOM_LEVELS, (level, zoom) => level > zoom],
]) {
  $(id).addEventListener('click', () => {
    const next = levels.find((level) => compare(level, state.zoom));
    if (next === undefined) return;
    state.zoom = next;
    render();
    save();
  });
}
$('undo').addEventListener('click', () => {
  finishAnimation();
  if (state.cursor > 0) applyChanges(board, state.history[--state.cursor], false);
  displayBoard = board.slice();
  render();
  save();
});
$('replay-start').addEventListener('click', () => {
  if (!videoReady && !(videoUrl === DEFAULT_VIDEO_URL && !video.hasAttribute('src'))) return;
  if (videoReady) {
    try {
      video.currentTime = 0;
    } catch (error) {
      console.error('動画を先頭に戻せませんでした:', error);
      notice('動画を先頭に戻せませんでした。');
      return;
    }
  }
  playVideo();
});
$('play').addEventListener('click', () => {
  if (!videoReady && !(videoUrl === DEFAULT_VIDEO_URL && !video.hasAttribute('src'))) return;
  if (video.paused) playVideo();
  else video.pause();
});
$('reset').addEventListener('click', () => {
  if (!window.confirm('盤面と手順をすべてリセットしますか？')) return;
  finishAnimation();
  board = Array(CELL_COUNT).fill(0);
  displayBoard = board.slice();
  state.history = [];
  state.cursor = 0;
  render();
  save();
});

function playVideo() {
  const source = videoUrl;
  if (!video.hasAttribute('src')) {
    video.src = source;
    renderVideoControls();
  }
  video.play().catch((error) => {
    if (source !== videoUrl) return;
    console.error('動画を再生できませんでした:', error);
    notice('動画を再生できませんでした。動画形式やブラウザの設定を確認してください。');
    renderVideoControls();
  });
}

for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, renderVideoControls);
video.addEventListener('loadedmetadata', () => {
  if (!videoUrl) return;
  videoReady = true;
  renderVideoControls();
});
video.addEventListener('error', () => {
  if (!videoUrl || !video.error) return;
  videoReady = false;
  console.error('動画を読み込めませんでした:', video.error);
  notice('動画を読み込めませんでした。対応する動画ファイルを選んでください。');
  renderVideoControls();
});

function closeSettings() {
  $('settings-panel').hidden = true;
  $('settings-open').setAttribute('aria-expanded', 'false');
}

function renderTransparencySettings() {
  $('transparency-controls').querySelectorAll('button').forEach((button, index) => {
    const team = state.teams[index];
    button.style.setProperty('--team-color', $('settings-form').elements.namedItem(`color-${index}`).value);
    const name = $('settings-form').elements.namedItem(`name-${index}`).value.trim() || team.name;
    button.textContent = `${name} 透明化: ${pendingTransparency[index] ? 'ON' : 'OFF'}`;
    button.setAttribute('aria-pressed', String(pendingTransparency[index]));
  });
}

function renderVideoStatus() {
  const file = $('video-file').files[0];
  if (file) $('video-status').textContent = `選択中: ${file.name}（保存後に読み込みます）`;
  else if (pendingVideoRemoval && videoUrl) $('video-status').textContent = '保存すると動画を解除します。';
  else if (pendingDefaultVideo) $('video-status').textContent = '保存するとデフォルト動画に戻します。';
  else if (videoUrl === DEFAULT_VIDEO_URL) $('video-status').textContent = 'デフォルト動画（再生時に読み込みます）';
  else $('video-status').textContent = videoName ? `選択済み: ${videoName}` : '動画は選択されていません。';
}

function openSettings() {
  pendingTransparency = [...state.transparentTeams];
  pendingTransparentEmpty = state.transparentEmpty;
  pendingVideoRemoval = false;
  pendingDefaultVideo = false;
  $('video-file').value = '';
  const container = $('team-settings');
  container.replaceChildren();
  state.teams.forEach((team, index) => {
    const row = document.createElement('div');
    row.className = 'team-setting';
    const label = document.createElement('label');
    label.textContent = `チーム ${index + 1}`;
    const name = document.createElement('input');
    name.type = 'text';
    name.name = `name-${index}`;
    name.value = team.name;
    name.maxLength = 20;
    name.required = true;
    name.addEventListener('input', () => {
      name.setCustomValidity('');
      renderTransparencySettings();
    });
    label.append(name);
    const color = document.createElement('input');
    color.type = 'color';
    color.name = `color-${index}`;
    color.value = team.color;
    color.setAttribute('aria-label', `チーム ${index + 1} の色`);
    color.addEventListener('input', renderTransparencySettings);
    row.append(label, color);
    container.append(row);
  });
  const transparencyControls = $('transparency-controls');
  transparencyControls.replaceChildren();
  state.teams.forEach((_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'transparency-button';
    button.addEventListener('click', () => {
      pendingTransparency[index] = !pendingTransparency[index];
      renderTransparencySettings();
    });
    transparencyControls.append(button);
  });
  renderTransparencySettings();
  renderVideoStatus();
  $('settings-panel').hidden = false;
  $('settings-open').setAttribute('aria-expanded', 'true');
}

$('settings-open').addEventListener('click', () => {
  if ($('settings-panel').hidden) openSettings();
  else closeSettings();
});
$('settings-cancel').addEventListener('click', closeSettings);
$('video-file').addEventListener('change', () => {
  pendingVideoRemoval = false;
  pendingDefaultVideo = false;
  renderVideoStatus();
});
$('video-remove').addEventListener('click', () => {
  $('video-file').value = '';
  pendingVideoRemoval = true;
  pendingDefaultVideo = false;
  renderVideoStatus();
});
$('video-default').addEventListener('click', () => {
  $('video-file').value = '';
  pendingVideoRemoval = false;
  pendingDefaultVideo = true;
  renderVideoStatus();
});
for (const [id, value] of [['transparent-all', true], ['transparent-none', false]]) {
  $(id).addEventListener('click', () => {
    pendingTransparency.fill(value);
    pendingTransparentEmpty = value;
    renderTransparencySettings();
  });
}

function replaceVideo(nextUrl, name, lazy = false) {
  const previousUrl = videoUrl;
  video.pause();
  videoUrl = nextUrl;
  videoName = name;
  videoReady = false;
  video.removeAttribute('src');
  video.load();
  if (videoUrl && !lazy) {
    video.src = videoUrl;
    video.load();
  }
  if (previousUrl && previousUrl.startsWith('blob:')) URL.revokeObjectURL(previousUrl);
  renderVideoControls();
}

$('settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const names = state.teams.map((_, i) => String(data.get(`name-${i}`)).trim());
  const invalidIndex = names.findIndex((name) => !name);
  if (invalidIndex !== -1) {
    const input = event.currentTarget.elements.namedItem(`name-${invalidIndex}`);
    input.setCustomValidity('チーム名を入力してください。');
    input.reportValidity();
    return;
  }
  const file = $('video-file').files[0];
  if (file && (file.size === 0 || (file.type && !file.type.startsWith('video/')))) {
    notice('再生できる動画ファイルを選んでください。');
    return;
  }
  let nextUrl = null;
  if (file) {
    try {
      nextUrl = URL.createObjectURL(file);
    } catch (error) {
      console.error('動画を開けませんでした:', error);
      notice('動画を開けませんでした。もう一度選択してください。');
      return;
    }
  }
  state.teams = names.map((name, i) => ({ name, color: String(data.get(`color-${i}`)) }));
  state.transparentTeams = [...pendingTransparency];
  state.transparentEmpty = pendingTransparentEmpty;
  if (file) replaceVideo(nextUrl, file.name);
  else if (pendingVideoRemoval) replaceVideo(null, '');
  else if (pendingDefaultVideo) replaceVideo(DEFAULT_VIDEO_URL, 'デフォルト動画', true);
  closeSettings();
  render();
  save();
});
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.error('全画面表示を切り替えられませんでした:', error);
    notice('全画面表示を切り替えられませんでした。');
  }
});

createBoard();
load();
displayBoard = board.slice();
render();
