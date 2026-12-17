import { Chess } from './node_modules/chess.js/dist/esm/chess.js';

/**
 * Livro alternativo local de repertórios curados por estilo de jogador.
 *
 * IMPORTANTE:
 * - Estas linhas são interpretações estilísticas de abertura para uso como
 *   fallback quando o bot histórico sai do livro empírico (players-book.json).
 * - Nenhuma linha atribui lances históricos específicos a partidas reais.
 * - O livro empírico tem prioridade em outro módulo.
 */
export const STYLE_REPERTOIRES = Object.freeze({
  fischer: {
    white: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4 e6 Bb3'
    ],
    black: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'
    ]
  },
  carlsen: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O a6 Bb3',
      'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O'
    ],
    black: [
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O'
    ]
  },
  nakamura: {
    white: [
      'Nf3 d5 g3 Nf6 Bg2 c6 O-O Bf5 d3 e6 Nbd2',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'
    ]
  },
  ding: {
    white: [
      'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2',
      'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4'
    ]
  },
  firouzja: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4',
      'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 c3 Nf6 Re1'
    ],
    black: [
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 c5'
    ]
  },
  mvl: {
    white: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1'
    ],
    black: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5',
      'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7'
    ]
  },
  kasparov: {
    white: [
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5',
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3'
    ],
    black: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 Be2 a6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'
    ]
  },
  karpov: {
    white: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O e3'
    ],
    black: [
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6',
      'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 b6'
    ]
  },
  tal: {
    white: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+'
    ],
    black: [
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Bg5 e6',
      'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6'
    ]
  },
  kramnik: {
    white: [
      'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2',
      'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Qc2 Bd6'
    ]
  },
  nepo: {
    white: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3',
      'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1 Nf6 c3'
    ],
    black: [
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6',
      'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7'
    ]
  },
  anand: {
    white: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e6 f3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4'
    ]
  },
  gukesh: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O a6 a4',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O e3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O a6',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 Bb4 cxd5 exd5 Bg5 h6'
    ]
  },
  prag: {
    white: [
      'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 a6 Bb3'
    ],
    black: [
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6',
      'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 c6'
    ]
  },
  arjun: {
    white: [
      'd4 Nf6 Bg5 Ne4 Bf4 c5 f3 Qa5+ c3 Nf6 d5',
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Bc5 d4'
    ],
    black: [
      'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5'
    ]
  },
  oro: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5'
    ],
    black: [
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'
    ]
  },
  supi: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 Bb3',
      'd4 Nf6 c4 e6 Nc3 Bb4 f3 d5 a3 Bxc3+ bxc3'
    ],
    black: [
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Bc5 Nb3 Ba7',
      'd4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6 Nc3 d6'
    ]
  },
  krikor: {
    white: [
      'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3'
    ],
    black: [
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6'
    ]
  },
  capablanca: {
    white: [
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 Nbd7 Nf3 O-O Rc1',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 d3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 Nc3 Nf6 O-O Be7',
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7'
    ]
  },
  polgar: {
    white: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 d4'
    ],
    black: [
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 d6 Be3 Nf6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'
    ]
  },
  morphy: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4',
      'e4 e5 f4 exf4 Nf3 g5 Bc4 Bg7 d4 d6 O-O'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 Re1 d5',
      'd4 f5 c4 e6 Nc3 Nf6 Nf3 Bb4 e3 O-O'
    ]
  },
  napoleon: {
    white: [
      // Interpretação livre do ataque clássico com 2.Qf3
      'e4 e5 Qf3 Nc6 Bc4 Nf6 Ne2 Bc5 c3 d6 d3',
      'e4 e5 Qf3 Nf6 Bc4 Nc6 Ne2 Bc5 d3',
      'e4 c5 Nf3 Nc6 Bc4 e6 O-O Nf6 d3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6',
      'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O'
    ]
  },
  abdusattorov: {
    white: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O a6 Re1',
      'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 c3 Nf6 d4'
    ],
    black: [
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 Nxc3 dxc3 Be7',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 dxc4 e4 Bb4 Bg5 c5'
    ]
  },
  keymer: {
    white: [
      'd4 Nf6 c4 e6 Nf3 d5 g3 Be7 Bg2 O-O O-O',
      'c4 e5 g3 Nf6 Bg2 d5 cxd5 Nxd5 Nc3 Nb6 Nf3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5',
      'd4 d5 c4 e6 Nf3 Nf6 Nc3 Be7 Bf4 O-O e3 Nbd7'
    ]
  },
  caruana: {
    white: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3',
      'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5'
    ],
    black: [
      'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Bd6',
      'd4 Nf6 c4 e6 Nf3 d5 Nc3 Bb4 Bg5 h6 Bxf6 Qxf6'
    ]
  },
  bacrot: {
    white: [
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 d3'
    ],
    black: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5'
    ]
  }
});

export const STYLE_IDS = Object.freeze(Object.keys(STYLE_REPERTOIRES));

const indexCache = new Map();

function positionKey(fen) {
  return String(fen).split(' ').slice(0, 4).join(' ');
}

function toUci(move) {
  return move.from + move.to + (move.promotion || '');
}

function addLineMoves(index, line, side) {
  const board = new Chess();
  const tokens = line.trim().split(/\s+/);
  for (const san of tokens) {
    if (!san) continue;
    const turn = board.turn();
    const key = positionKey(board.fen());
    const played = board.move(san);
    if (!played) {
      throw new Error(`Lance inválido na linha curada (${san}): ${line}`);
    }
    if (turn === side) {
      const uci = toUci(played);
      let list = index.get(key);
      if (!list) {
        list = [];
        index.set(key, list);
      }
      if (!list.includes(uci)) {
        list.push(uci);
      }
    }
  }
}

function getPlayerIndex(id) {
  let index = indexCache.get(id);
  if (index) return index;

  index = new Map();
  const repertoire = STYLE_REPERTOIRES[id];
  for (const line of repertoire.white) {
    addLineMoves(index, line, 'w');
  }
  for (const line of repertoire.black) {
    addLineMoves(index, line, 'b');
  }
  indexCache.set(id, index);
  return index;
}

/**
 * Retorna os lances UCI legais nas linhas estilísticas curadas para o jogador `id`
 * que passam pela posição atual da instância `game` (chess.js).
 *
 * @param {string} id Identificador do perfil de estilo (ex.: "fischer", "napoleon").
 * @param {Chess} game Instância Chess do chess.js na posição atual.
 * @returns {string[]} Array de strings UCI legais, ou [] se não houver linha correspondente.
 */
export function styleCandidates(id, game) {
  if (
    typeof id !== 'string' ||
    !game ||
    typeof game.fen !== 'function' ||
    typeof game.moves !== 'function'
  ) {
    return [];
  }

  const normalizedId = id.trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(STYLE_REPERTOIRES, normalizedId)) {
    return [];
  }

  const index = getPlayerIndex(normalizedId);
  const raw = index.get(positionKey(game.fen()));
  if (!raw || raw.length === 0) return [];

  const legal = new Set(game.moves({ verbose: true }).map(toUci));
  return raw.filter(uci => legal.has(uci));
}
