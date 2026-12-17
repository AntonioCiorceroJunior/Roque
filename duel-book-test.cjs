const assert = require('node:assert/strict');
const Chess = require('chess.js').Chess;
const roster = require('./duel-roster.json');
const duelBook = require('./duel-book.json');
const playersBook = require('./players-book.json');

const book = { ...playersBook, ...duelBook };

assert(Array.isArray(roster), 'Roster must be an array');
console.log(`Roster length: ${roster.length}`);

const ids = new Set(roster.map(p => p.id));
assert.equal(ids.size, roster.length);
for (const id of Object.keys(duelBook)) assert(ids.has(id), 'Repertório sem perfil ' + id);
const newEntries = new Set();
const positionCount = new Set();

for (const player of roster) {
  assert(player.id, 'Player must have an id');
  assert(player.rating > 0, 'Player rating must be positive');
  assert(player.name, 'Player must have a name');
  assert(Array.isArray(player.events) && player.events.length > 0, 'Player must have nonempty events');
  assert(book[player.id], `Player ${player.id} must have a book entry`);
  assert(player.games > 0, 'Player must have games played');
  assert(Object.keys(book[player.id].positions).length > 0, 'Player must have positions played');

  if (!playersBook[player.id]) {
    newEntries.add(player.id);
  }

  const tested = new Set();
  for (const fen4 in book[player.id].positions) {
    positionCount.add(fen4);
    const side = fen4.split(' ')[1];
    const moves = tested.has(side) && !process.env.FULL_BOOK_TEST ? null : new Set(new Chess(fen4 + ' 0 1').moves({ verbose: true }).map(m => m.lan));
    tested.add(side);
    for (const uci in book[player.id].positions[fen4]) {
      assert(Number.isInteger(book[player.id].positions[fen4][uci]) && book[player.id].positions[fen4][uci] > 0, `Invalid count for ${uci}`);
      assert.match(uci, /^[a-h][1-8][a-h][1-8][qrbn]?$/);
      if (moves) assert(moves.has(uci), `Invalid move ${uci} for ${player.id} at ${fen4}`);
    }
  }
}

console.log(`New entries: ${newEntries.size}`);
console.log(`Position count: ${positionCount.size}`);
