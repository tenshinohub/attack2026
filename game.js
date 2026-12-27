const SIZE = 45;
const CELL_COUNT = SIZE * SIZE;

function makeMove(board, index, team, flip = true) {
  if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT || board[index] !== 0 || ![1, 2, 3].includes(team)) return [];
  const changes = [{ index, before: 0, after: team }];
  if (!flip) return changes;
  const row = Math.floor(index / SIZE);
  const column = index % SIZE;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const captured = [];
      let r = row + dr;
      let c = column + dc;
      while (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
        const target = r * SIZE + c;
        const value = board[target];
        if (value === 0) break;
        if (value === team) {
          if (captured.length) changes.push(...captured);
          break;
        }
        captured.push({ index: target, before: value, after: team });
        r += dr;
        c += dc;
      }
    }
  }
  return changes;
}

function applyChanges(board, changes, forward = true) {
  for (const change of changes) board[change.index] = forward ? change.after : change.before;
}

function groupFlipsByDistance(changes) {
  const origin = changes[0].index;
  const groups = [];
  for (const change of changes.slice(1)) {
    const distance = Math.max(
      Math.abs(Math.floor(change.index / SIZE) - Math.floor(origin / SIZE)),
      Math.abs(change.index % SIZE - origin % SIZE),
    );
    if (!groups[distance - 1]) groups[distance - 1] = [];
    groups[distance - 1].push(change);
  }
  return groups;
}

if (typeof module !== 'undefined') module.exports = { SIZE, CELL_COUNT, makeMove, applyChanges, groupFlipsByDistance };
