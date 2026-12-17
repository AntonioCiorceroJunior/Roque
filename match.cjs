const { Chess } = require('chess.js');

module.exports = function match() {
  let game = new Chess();
  let revision = 0;
  let joined = false;
  let white = 'host';
  let result = '';
  let votes = new Set();

  function state(role) {
    return {
      fen: game.fen(),
      side: role === white ? 'w' : 'b',
      turn: game.turn(),
      joined,
      result,
      ending: !result?'':result==='empate'?'draw':result.includes('brancas')?'w':'b',
      revision,
      moves: game.history(),
      last: game.history({ verbose: true }).at(-1)?.lan,
      voted: votes.has(role)
    };
  }

  function act(role, action, rev, move) {
    if(!['host','guest'].includes(role)) throw Error('role');
    if (action === 'join') {
      if (role === 'guest' && !joined) {
        joined = true;
        revision++;
      }
      return state(role);
    }

    if (!joined || rev !== revision) {
      throw new Error('Invalid action');
    }

    if (action === 'move') {
      if (result || game.turn() !== (role === white ? 'w' : 'b') || typeof move!=='string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) {
        throw new Error('Invalid move');
      }
      if(!game.moves({verbose:true}).some(m=>m.lan===move))throw Error('move');
      if (game.move(move)) {
        if (game.isCheckmate()) {
          result = game.turn() === 'w' ? 'Vitória das pretas' : 'Vitória das brancas';
        } else if (game.isDraw()) {
          result = 'empate';
        }
        revision++;
      }
    } else if (action === 'resign' && !result) {
      result = role === white ? 'Vitória das pretas' : 'Vitória das brancas';
      revision++;
    } else if (action === 'rematch' && result && !votes.has(role)) {
      votes.add(role);
      revision++;
      if (votes.size===2) {
        game = new Chess();
        votes.clear();
        result = '';
        white=white==='host'?'guest':'host';
      }
    } else {
      throw new Error('Invalid action');
    }



    return state(role);
  }

  return { act, state };
};
