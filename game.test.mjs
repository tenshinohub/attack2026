import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import game from './game.js';

const { SIZE, CELL_COUNT, makeMove, applyChanges, groupFlipsByDistance } = game;

test('複数の相手チームを8方向に挟んで反転し、元に戻せる', () => {
  const board = Array(CELL_COUNT).fill(0);
  const center = 22 * SIZE + 22;
  for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
    board[center + dr * SIZE + dc] = 2;
    board[center + 2 * dr * SIZE + 2 * dc] = 3;
    board[center + 3 * dr * SIZE + 3 * dc] = 1;
  }
  const before = [...board];
  const changes = makeMove(board, center, 1);
  assert.equal(changes.length, 17);
  applyChanges(board, changes);
  for (const change of changes) assert.equal(board[change.index], 1);
  applyChanges(board, changes, false);
  assert.deepEqual(board, before);
});

test('空きマスや盤端を越えて反転せず、挟めなくても取得できる', () => {
  const board = Array(CELL_COUNT).fill(0);
  board[44] = 2;
  board[43] = 1;
  board[46] = 2;
  board[48] = 1;
  assert.deepEqual(makeMove(board, 45, 1), [{ index: 45, before: 0, after: 1 }]);
});

test('反転オフ、取得済みマス、範囲外を扱う', () => {
  const board = Array(CELL_COUNT).fill(0);
  board[1] = 2;
  board[2] = 1;
  assert.deepEqual(makeMove(board, 0, 1, false), [{ index: 0, before: 0, after: 1 }]);
  assert.deepEqual(makeMove(board, 1, 1), []);
  assert.deepEqual(makeMove(board, CELL_COUNT, 1), []);
});

test('反転マスを方向に関係なく取得マスからの距離順にまとめる', () => {
  const center = 22 * SIZE + 22;
  const changes = [center, center - 1, center - 2, center + SIZE, center + 2 * SIZE]
    .map((index) => ({ index, before: 2, after: 1 }));
  const groups = groupFlipsByDistance(changes);
  assert.deepEqual(groups.map((group) => group.map((change) => change.index)), [
    [center - 1, center + SIZE],
    [center - 2, center + 2 * SIZE],
  ]);
  assert.deepEqual(groupFlipsByDistance(changes.slice(0, 1)), []);
});
