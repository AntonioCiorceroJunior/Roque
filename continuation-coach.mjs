import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import {
  normalizeNotationMode,
  describeMove,
  formatMoveText,
  formatMoveHtml
} from './notation.mjs';

const PIECE_META = {
  p: { name: 'peão', cap: 'Peão', art: 'o', indef: 'um', val: 1 },
  n: { name: 'cavalo', cap: 'Cavalo', art: 'o', indef: 'um', val: 3 },
  b: { name: 'bispo', cap: 'Bispo', art: 'o', indef: 'um', val: 3 },
  r: { name: 'torre', cap: 'Torre', art: 'a', indef: 'uma', val: 5 },
  q: { name: 'dama', cap: 'Dama', art: 'a', indef: 'uma', val: 9 },
  k: { name: 'rei', cap: 'Rei', art: 'o', indef: 'um', val: 100 }
};

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set([
  'c3', 'd3', 'e3', 'f3',
  'c4', 'd4', 'e4', 'f4',
  'c5', 'd5', 'e5', 'f5',
  'c6', 'd6', 'e6', 'f6'
]);

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export const DIFFICULTY_PRESETS = {
  friendly: { id: 'friendly', label: 'Amigável', level: 2, depth: 6, desc: 'Adversário acessível para praticar ideias com calma.' },
  balanced: { id: 'balanced', label: 'Equilibrado', level: 5, depth: 7, desc: 'Desafio intermediário que pune descuidos claros.' },
  challenging: { id: 'challenging', label: 'Desafiador', level: 10, depth: 8, desc: 'Adversário mais firme para testar seu plano.' }
};

export const TEACHER_COACH_PROFILES = {
  clara: {
    id: 'clara',
    defaultDifficulty: 'friendly',
    priorityOrder: ['safety', 'development', 'center', 'tactics', 'plan'],
    start: {
      playerTurn: 'Ótimo! Agora a teoria terminou e a partida é toda sua. Vamos aplicar os fundamentos: centro firme, peças ativas e rei protegido.',
      botTurn: 'A linha chegou a um ponto em que o adversário joga primeiro. Observe a resposta dele e já vamos planejar a sua reação com calma!'
    },
    verdictLead: {
      best: [
        'Excelente escolha! Você leu a posição com muita clareza.',
        'Lance muito limpo! É exatamente o que os fundamentos pedem aqui.',
        'Parabéns — jogada precisa e bem conectada com o resto do seu exército.'
      ],
      good: [
        'Bom lance! Mantém sua posição saudável e fácil de jogar.',
        'Muito bem, decisão sólida e coerente com a posição.',
        'Boa jogada! Você segue organizando suas peças sem criar fraquezas.'
      ],
      inaccuracy: [
        'Calma — esse lance funciona, mas existe uma opção mais precisa aqui.',
        'Quase lá! Esse lance cede um pequeno detalhe que podemos melhorar.'
      ],
      mistake: [
        'Vamos pausar um segundo nesse lance: ele deixa uma brecha importante.',
        'Atenção aqui — esse lance dificulta sua posição. Veja o porquê antes de seguir.'
      ],
      blunder: [
        'Opa, pare e olhe comigo! Esse lance traz um risco tático sério agora.',
        'Cuidado! Antes de o adversário responder, vale revisar esse lance com calma.'
      ]
    },
    botLead: [
      'Veja o que o adversário acabou de fazer:',
      'O adversário respondeu — vamos ler a intenção dele:',
      'Lance do adversário no tabuleiro:'
    ],
    retryEncouragement: 'Perfeito! Posição restaurada — olhe as peças com calma e teste uma ideia mais segura.',
    continueNote: 'Tudo bem, vamos continuar daqui e aprender a lidar com essa posição na prática!',
    endings: {
      win: 'Parabéns pela vitória! Você conduziu a abertura até o fim aplicando os princípios com muita clareza.',
      loss: 'Foi uma ótima partida de aprendizado! Cada erro revisado aqui vira visão de jogo na próxima.',
      draw: 'Empate bem lutado! Você manteve a posição segura do início ao fim.'
    },
    hintPrefix: {
      1: 'Pense no princípio principal agora:',
      2: 'Olhe com carinho para esta peça:',
      3: 'Aqui está a sugestão completa para você entender o porquê:'
    }
  },
  rafael: {
    id: 'rafael',
    defaultDifficulty: 'balanced',
    priorityOrder: ['tactics', 'plan', 'center', 'development', 'safety'],
    start: {
      playerTurn: 'Agora sim começa a luta de verdade! Mantenha a iniciativa, procure alvos diretos e não deixe o adversário respirar.',
      botTurn: 'É a vez do adversário nesta posição — olho vivo na resposta dele para contra-atacar assim que surgir uma brecha!'
    },
    verdictLead: {
      best: [
        'Na mosca! Jogada afiada que mantém a pressão no máximo.',
        'Excelente golpe posicional! Você tomou as rédeas da posição.',
        'Jogada de impacto! Exatamente o lance mais enérgico aqui.'
      ],
      good: [
        'Boa jogada! Mantém o ritmo ativo e pressiona o adversário.',
        'Firme! Suas peças continuam vivas e com bons alvos.',
        'Lance prático e combativo — o jogo segue quente.'
      ],
      inaccuracy: [
        'Opa, você tirou um pouco o pé do acelerador aqui.',
        'Esse lance é jogável, mas havia uma opção mais incisiva para manter a iniciativa.'
      ],
      mistake: [
        'Alerta tático! Esse lance entrega iniciativa e abre espaço para o contra-ataque.',
        'Cuidado com o ritmo — esse lance deixa o adversário virar o jogo sobre você.'
      ],
      blunder: [
        'Perigo imediato! Esse lance abre uma tática forte contra você.',
        'Pare tudo! O adversário ganha um golpe direto se você deixar esse lance no tabuleiro.'
      ]
    },
    botLead: [
      'O adversário tentou reagir:',
      'Olho aberto na resposta dele:',
      'Atenção ao que o adversário colocou no tabuleiro:'
    ],
    retryEncouragement: 'Isso aí! Tabuleiro de volta — procure o lance mais ativo e seguro agora.',
    continueNote: 'Corajoso! Vamos seguir na luta e buscar contrajogo daqui.',
    endings: {
      win: 'Vitória de respeito! Você aproveitou a abertura e pressionou até derrubar a defesa.',
      loss: 'Batalha intensa! Voltar nos momentos táticos dessa partida vai afiar ainda mais seu ataque.',
      draw: 'Duelo equilibrado até o último lance! Faltou pouco para quebrar a defesa.'
    },
    hintPrefix: {
      1: 'Olhe onde está a energia da posição:',
      2: 'A ação passa por esta peça:',
      3: 'Lance mais afiado da posição:'
    }
  },
  helena: {
    id: 'helena',
    defaultDifficulty: 'balanced',
    priorityOrder: ['safety', 'plan', 'center', 'tactics', 'development'],
    start: {
      playerTurn: 'A estrutura inicial está pronta. Agora nossa prioridade é harmonia entre as peças, profilaxia contra ameaças e planos claros.',
      botTurn: 'O adversário joga primeiro daqui. Vamos observar o que ele pretende para neutralizar o plano dele com elegância.'
    },
    verdictLead: {
      best: [
        'Leitura estratégica impecável! Cada peça agora protege e coopera.',
        'Preciso e econômico — nenhuma fraqueza desnecessária.',
        'Excelente lance posicional! Você consolidou o controle da posição.'
      ],
      good: [
        'Sólido e confiável! Sua estrutura continua bem amarrada.',
        'Boa escolha — mantém a coordenação e não cede alvos fáceis.',
        'Jogada equilibrada, mantendo a posição totalmente sob controle.'
      ],
      inaccuracy: [
        'Pequeno detalhe estrutural: há uma forma mais harmônica de conduzir esta posição.',
        'Esse lance é aceitável, mas concede uma pequena folga estratégica ao adversário.'
      ],
      mistake: [
        'Atenção à coordenação: esse lance cria uma fragilidade que o adversário pode explorar.',
        'Esse lance desorganiza sua estrutura. Veja o ponto sensível antes de confirmar.'
      ],
      blunder: [
        'Cuidado! Esse lance quebra sua defesa e permite uma resposta decisiva.',
        'Pare e revise comigo: sua posição perde solidez imediata com essa jogada.'
      ]
    },
    botLead: [
      'Vamos ler o plano por trás do lance adversário:',
      'O adversário jogou — veja o que muda na estrutura:',
      'Observe com atenção a resposta dele:'
    ],
    retryEncouragement: 'Ótima postura! Posição restaurada — escolha o lance que mantém sua estrutura mais firme.',
    continueNote: 'Sem problema — vamos defender essa posição com calma e reorganizar as peças.',
    endings: {
      win: 'Vitória muito madura! Você neutralizou o adversário e converteu sua estrutura com paciência.',
      loss: 'Partida rica em lições estratégicas. Revisar onde a estrutura abriu brechas vale ouro.',
      draw: 'Empate sólido! Você manteve o equilíbrio posicional com segurança.'
    },
    hintPrefix: {
      1: 'Pense na profilaxia e na harmonia das peças:',
      2: 'Considere melhorar ou ativar esta peça:',
      3: 'A continuação mais sólida aqui é:'
    }
  },
  caio: {
    id: 'caio',
    defaultDifficulty: 'balanced',
    priorityOrder: ['plan', 'center', 'tactics', 'development', 'safety'],
    start: {
      playerTurn: 'Saímos da teoria para o jogo prático! A partir daqui o segredo é conectar cada lance ao plano da abertura e buscar contrajogo ativo.',
      botTurn: 'Começamos com a vez do adversário. Vamos ver qual caminho prático ele escolhe para adaptar nosso plano na hora!'
    },
    verdictLead: {
      best: [
        'Mandou muito bem! Lance dinâmico que encaixa perfeitamente no plano.',
        'Exato! Você encontrou a ideia mais prática e eficiente da posição.',
        'Excelente visão — esse lance gera problemas reais para o adversário.'
      ],
      good: [
        'Boa jogada prática! Mantém flexibilidade e bons planos à frente.',
        'Funciona muito bem — suas peças seguem coordenadas e com objetivo.',
        'Bom ritmo! Você preserva a energia da posição.'
      ],
      inaccuracy: [
        'Esse lance deixa o adversário se organizar fácil demais — havia um plano mais ativo.',
        'Pequena imprecisão prática: vale conferir uma alternativa que gera mais pressão.'
      ],
      mistake: [
        'Ops — esse lance cede terreno importante e facilita o plano do adversário.',
        'Atenção: você acabou abrindo um alvo claro. Veja a alternativa antes de seguir.'
      ],
      blunder: [
        'Opa, erro sério aqui! Esse lance dá um alvo imediato para o adversário punir.',
        'Segura esse lance — há uma resposta direta muito forte contra ele.'
      ]
    },
    botLead: [
      'Veja como o adversário respondeu na prática:',
      'Novo cenário no tabuleiro após o lance dele:',
      'O adversário mexeu — hora de adaptar o plano:'
    ],
    retryEncouragement: 'Boa! Voltamos o lance — agora teste uma jogada mais alinhada ao plano.',
    continueNote: 'Fechado! Vamos jogar a posição prática e buscar recursos dinâmicos.',
    endings: {
      win: 'Grande vitória! Você transformou a abertura em um plano vencedor no jogo real.',
      loss: 'Bom treino prático! Rejogar a partir dessa mesma abertura vai fixar os padrões rápido.',
      draw: 'Empate dinâmico e bem jogado! Os dois lados lutaram bem pelos desequilíbrios.'
    },
    hintPrefix: {
      1: 'Conecte o lance ao plano da posição:',
      2: 'A peça-chave neste momento está aqui:',
      3: 'A melhor escolha prática na posição é:'
    }
  }
};

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getTeacherProfile(teacherOrId) {
  const id = typeof teacherOrId === 'string' ? teacherOrId : teacherOrId?.id;
  return TEACHER_COACH_PROFILES[id] || TEACHER_COACH_PROFILES.clara;
}

export function getDifficultyPreset(presetId, teacherOrId) {
  if (presetId && DIFFICULTY_PRESETS[presetId]) return DIFFICULTY_PRESETS[presetId];
  const profile = getTeacherProfile(teacherOrId);
  return DIFFICULTY_PRESETS[profile.defaultDifficulty] || DIFFICULTY_PRESETS.friendly;
}

export function uciToMoveObj(uci) {
  if (!uci || typeof uci !== 'string' || uci.length < 4 || uci === '(none)') return null;
  const obj = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length >= 5 && 'qrbn'.includes(uci[4].toLowerCase())) {
    obj.promotion = uci[4].toLowerCase();
  }
  return obj;
}

function pieceLabel(type, withIndef = false) {
  const info = PIECE_META[type] || PIECE_META.p;
  return `${withIndef ? info.indef : info.art} ${info.name}`;
}

function pickVariant(arr, seed = 0) {
  if (!Array.isArray(arr) || !arr.length) return '';
  return arr[Math.abs(seed) % arr.length];
}

function squareToCoords(sq) {
  return [sq.charCodeAt(0) - 97, Number(sq[1])];
}

function coordsToSquare(f, r) {
  if (f < 0 || f > 7 || r < 1 || r > 8) return null;
  return String.fromCharCode(97 + f) + r;
}

export function getPieceAttacksOnBoard(chess, fromSq) {
  const piece = chess.get(fromSq);
  if (!piece) return [];
  const [f, r] = squareToCoords(fromSq);
  const attacked = [];

  const pushIfValid = (nf, nr) => {
    const sq = coordsToSquare(nf, nr);
    if (sq) attacked.push(sq);
  };

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? 1 : -1;
    pushIfValid(f - 1, r + dir);
    pushIfValid(f + 1, r + dir);
    return attacked;
  }

  if (piece.type === 'n') {
    for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
      pushIfValid(f + df, r + dr);
    }
    return attacked;
  }

  if (piece.type === 'k') {
    for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      pushIfValid(f + df, r + dr);
    }
    return attacked;
  }

  const dirs = [];
  if (piece.type === 'b' || piece.type === 'q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (piece.type === 'r' || piece.type === 'q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);

  for (const [df, dr] of dirs) {
    for (let step = 1; step <= 7; step++) {
      const sq = coordsToSquare(f + df * step, r + dr * step);
      if (!sq) break;
      attacked.push(sq);
      if (chess.get(sq)) break;
    }
  }
  return attacked;
}

function getAllPieces(chess, color = null) {
  const list = [];
  const board = chess.board();
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = board[row][col];
      if (!cell) continue;
      if (!color || cell.color === color) list.push(cell);
    }
  }
  return list;
}

export function getAttackersOfSquare(chess, targetSq, byColor) {
  const attackers = [];
  const pieces = getAllPieces(chess, byColor);
  for (const p of pieces) {
    if (p.square === targetSq) continue;
    const rays = getPieceAttacksOnBoard(chess, p.square);
    if (rays.includes(targetSq)) attackers.push(p);
  }
  attackers.sort((a, b) => (PIECE_META[a.type]?.val || 1) - (PIECE_META[b.type]?.val || 1));
  return attackers;
}

function countUndevelopedMinors(chess, color) {
  const homeRank = color === 'w' ? '1' : '8';
  return getAllPieces(chess, color).filter(
    p => (p.type === 'n' || p.type === 'b') && p.square[1] === homeRank
  ).length;
}

function getKingSquare(chess, color) {
  const k = getAllPieces(chess, color).find(p => p.type === 'k');
  return k ? k.square : null;
}

function canStillCastle(fen, color) {
  const rights = String(fen || '').split(' ')[2] || '-';
  return color === 'w' ? (rights.includes('K') || rights.includes('Q')) : (rights.includes('k') || rights.includes('q'));
}

function isKingCastled(chess, color) {
  const kSq = getKingSquare(chess, color);
  if (!kSq) return false;
  const rank = color === 'w' ? '1' : '8';
  if (kSq[1] !== rank) return false;
  return kSq[0] === 'g' || kSq[0] === 'h' || kSq[0] === 'c' || kSq[0] === 'b';
}

function areRooksConnected(chess, color) {
  const homeRank = color === 'w' ? '1' : '8';
  const rooks = getAllPieces(chess, color).filter(p => p.type === 'r' && p.square[1] === homeRank);
  if (rooks.length < 2) return false;
  const f1 = rooks[0].square.charCodeAt(0) - 97;
  const f2 = rooks[1].square.charCodeAt(0) - 97;
  const lo = Math.min(f1, f2);
  const hi = Math.max(f1, f2);
  for (let f = lo + 1; f < hi; f++) {
    if (chess.get(FILES[f] + homeRank)) return false;
  }
  return true;
}

function getFilePawnStatus(chess, fileChar, color) {
  const opp = color === 'w' ? 'b' : 'w';
  let ownPawns = 0;
  let oppPawns = 0;
  for (let r = 1; r <= 8; r++) {
    const p = chess.get(fileChar + r);
    if (!p || p.type !== 'p') continue;
    if (p.color === color) ownPawns++;
    else if (p.color === opp) oppPawns++;
  }
  if (ownPawns === 0 && oppPawns === 0) return 'open';
  if (ownPawns === 0 && oppPawns > 0) return 'semi-open';
  return 'closed';
}

function findPassedPawns(chess, color) {
  const opp = color === 'w' ? 'b' : 'w';
  const dir = color === 'w' ? 1 : -1;
  const ownPawns = getAllPieces(chess, color).filter(p => p.type === 'p');
  const oppPawns = getAllPieces(chess, opp).filter(p => p.type === 'p');
  const passed = [];
  for (const p of ownPawns) {
    const [pf, pr] = squareToCoords(p.square);
    const blocked = oppPawns.some(op => {
      const [of, or] = squareToCoords(op.square);
      if (Math.abs(of - pf) > 1) return false;
      return dir === 1 ? or > pr : or < pr;
    });
    if (!blocked) passed.push(p.square);
  }
  return passed;
}

export function detectGamePhase(chess) {
  const pieces = getAllPieces(chess);
  let nonPawnMaterial = 0;
  let queens = 0;
  for (const p of pieces) {
    if (p.type === 'k' || p.type === 'p') continue;
    nonPawnMaterial += PIECE_META[p.type]?.val || 0;
    if (p.type === 'q') queens++;
  }
  if (queens === 0 && nonPawnMaterial <= 22) return 'endgame';
  if (nonPawnMaterial <= 16) return 'endgame';
  const moveNum = chess.moveNumber();
  const undevW = countUndevelopedMinors(chess, 'w');
  const undevB = countUndevelopedMinors(chess, 'b');
  if (moveNum <= 10 && (undevW + undevB) >= 3) return 'opening';
  return 'middlegame';
}

export function getGameResultInfo(chess, playerColor) {
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    const playerWon = winner === playerColor;
    return {
      over: true,
      outcome: playerWon ? 'win' : 'loss',
      endingMark: winner,
      title: playerWon ? 'Xeque-mate! Você venceu' : 'Xeque-mate · Fim da partida',
      reason: playerWon
        ? 'Você aplicou xeque-mate no rei adversário.'
        : 'O adversário aplicou xeque-mate no seu rei.'
    };
  }
  if (chess.isStalemate()) {
    return {
      over: true,
      outcome: 'draw',
      endingMark: 'draw',
      title: 'Empate por afogamento',
      reason: 'O lado da vez não tem lances legais e o rei não está em xeque.'
    };
  }
  if (chess.isInsufficientMaterial()) {
    return {
      over: true,
      outcome: 'draw',
      endingMark: 'draw',
      title: 'Empate por material insuficiente',
      reason: 'Nenhum dos lados tem peças suficientes para aplicar xeque-mate.'
    };
  }
  if (chess.isThreefoldRepetition()) {
    return {
      over: true,
      outcome: 'draw',
      endingMark: 'draw',
      title: 'Empate por tripla repetição',
      reason: 'A mesma posição ocorreu três vezes na partida.'
    };
  }
  const halfMoves = Number(chess.fen().split(' ')[4] || 0);
  if (halfMoves >= 100) {
    return {
      over: true,
      outcome: 'draw',
      endingMark: 'draw',
      title: 'Empate pela regra dos 50 lances',
      reason: 'Foram 50 lances seguidos sem captura nem avanço de peão.'
    };
  }
  return {
    over: true,
    outcome: 'draw',
    endingMark: 'draw',
    title: 'Empate',
    reason: 'A partida terminou empatada.'
  };
}

export function findVerifiedThreatsOnTurn(fen) {
  const pos = new Chess(fen);
  const oppMoves = pos.moves({ verbose: true });
  if (!oppMoves.length) return null;

  const mateReply = oppMoves.find(m => m.san.endsWith('#'));
  if (mateReply) {
    return {
      kind: 'mate',
      netLoss: 100,
      hanging: true,
      victim: 'k',
      reply: mateReply
    };
  }

  let worst = null;
  for (const r of oppMoves) {
    if (!r.captured) continue;
    const victimVal = PIECE_META[r.captured]?.val || 1;
    const attackerVal = PIECE_META[r.piece]?.val || 1;
    const afterR = new Chess(r.after);
    const recaptures = afterR.moves({ verbose: true }).filter(x => x.to === r.to);

    let netLoss = 0;
    let hanging = false;
    if (recaptures.length === 0) {
      netLoss = victimVal;
      hanging = true;
    } else if (victimVal > attackerVal) {
      netLoss = victimVal - attackerVal;
    }

    if (netLoss > 0) {
      if (!worst || netLoss > worst.netLoss || (netLoss === worst.netLoss && hanging && !worst.hanging)) {
        worst = {
          kind: hanging ? 'hanging' : 'material',
          netLoss,
          hanging,
          victim: r.captured,
          reply: r
        };
      }
    }
  }
  if (worst) return worst;

  // Safe disruptive check
  for (const r of oppMoves) {
    if (!r.san.endsWith('+')) continue;
    const afterR = new Chess(r.after);
    const replies = afterR.moves({ verbose: true });
    const capturedSafely = replies.some(
      x => x.to === r.to && (PIECE_META[x.piece]?.val || 1) <= (PIECE_META[r.piece]?.val || 1)
    );
    if (!capturedSafely && replies.length <= 4) {
      return {
        kind: 'check',
        netLoss: 0,
        hanging: false,
        victim: 'k',
        reply: r
      };
    }
  }

  return null;
}

function findHangingPiecesFor(chess, color) {
  const opp = color === 'w' ? 'b' : 'w';
  const hanging = [];
  for (const p of getAllPieces(chess, color)) {
    if (p.type === 'k') continue;
    const attackers = getAttackersOfSquare(chess, p.square, opp);
    if (!attackers.length) continue;
    const defenders = getAttackersOfSquare(chess, p.square, color);
    const pVal = PIECE_META[p.type]?.val || 1;
    const minAtt = PIECE_META[attackers[0].type]?.val || 1;
    if (defenders.length === 0) {
      hanging.push({ ...p, undefended: true, netRisk: pVal, attacker: attackers[0] });
    } else if (minAtt < pVal) {
      hanging.push({ ...p, undefended: false, netRisk: pVal - minAtt, attacker: attackers[0] });
    }
  }
  hanging.sort((a, b) => b.netRisk - a.netRisk);
  return hanging;
}

function findCreatedAttacks(chessBefore, chessAfter, move) {
  const moverColor = move.color;
  const oppColor = moverColor === 'w' ? 'b' : 'w';
  const moverVal = PIECE_META[move.promotion || move.piece]?.val || 1;
  const attackedSquares = getPieceAttacksOnBoard(chessAfter, move.to);

  // Verify the moved piece is not simply captured for free on move.to
  const oppReplies = chessAfter.moves({ verbose: true });
  const freeCaptureOnMover = oppReplies.some(r => {
    if (r.to !== move.to) return false;
    const afterCap = new Chess(r.after);
    const recaps = afterCap.moves({ verbose: true }).filter(x => x.to === move.to);
    return recaps.length === 0 || (PIECE_META[r.piece]?.val || 1) < moverVal;
  });

  if (freeCaptureOnMover) return { targets: [], isFork: false };

  const targets = [];
  for (const sq of attackedSquares) {
    const target = chessAfter.get(sq);
    if (!target || target.color !== oppColor) continue;
    const tVal = PIECE_META[target.type]?.val || 1;
    const defenders = getAttackersOfSquare(chessAfter, sq, oppColor);
    const undefended = target.type !== 'k' && defenders.length === 0;
    const higherValue = target.type !== 'k' && tVal > moverVal;
    const wasAlreadyAttackedByMover = move.from !== move.to && getPieceAttacksOnBoard(chessBefore, move.from).includes(sq);

    if (target.type === 'k' || undefended || higherValue || (!wasAlreadyAttackedByMover && tVal >= 3)) {
      targets.push({
        square: sq,
        type: target.type,
        undefended,
        higherValue,
        priority: target.type === 'k' ? 50 : (undefended ? 20 + tVal : (higherValue ? 15 + tVal : tVal))
      });
    }
  }
  targets.sort((a, b) => b.priority - a.priority);

  const highTargets = targets.filter(t => t.type === 'k' || t.undefended || t.higherValue);
  const isFork = highTargets.length >= 2;
  return { targets, isFork, highTargets };
}

function checkSavedOrDefended(chessBefore, chessAfter, move) {
  const color = move.color;
  const beforeHanging = findHangingPiecesFor(chessBefore, color);
  if (!beforeHanging.length) return { savedSelf: null, defendedAlly: null };

  const afterHanging = findHangingPiecesFor(chessAfter, color);
  const afterHangingSqs = new Set(afterHanging.map(h => h.square));

  const movedWasHanging = beforeHanging.find(h => h.square === move.from);
  let savedSelf = null;
  if (movedWasHanging && !afterHangingSqs.has(move.to)) {
    savedSelf = { piece: move.piece, from: move.from, to: move.to };
  }

  let defendedAlly = null;
  for (const h of beforeHanging) {
    if (h.square === move.from) continue;
    if (!afterHangingSqs.has(h.square)) {
      // Confirm piece still exists on h.square
      const stillThere = chessAfter.get(h.square);
      if (stillThere && stillThere.color === color && stillThere.type === h.type) {
        defendedAlly = { piece: h.type, square: h.square };
        break;
      }
    }
  }

  return { savedSelf, defendedAlly };
}

function checkKingShieldWeakened(chessBefore, move) {
  if (move.piece !== 'p' || move.captured) return false;
  const color = move.color;
  const kSq = getKingSquare(chessBefore, color);
  if (!kSq) return false;
  const moveNum = chessBefore.moveNumber();

  // Early f3/g4 or f6/g5 with king still on e1/e8
  if (moveNum <= 8) {
    if (color === 'w' && kSq === 'e1' && ['f3', 'f4', 'g4'].includes(move.to)) return true;
    if (color === 'b' && kSq === 'e8' && ['f6', 'f5', 'g5'].includes(move.to)) return true;
  }

  // Pushing pawn directly in front of castled king (f/g/h on kingside, a/b/c on queenside)
  if (isKingCastled(chessBefore, color)) {
    const kf = kSq.charCodeAt(0) - 97;
    const pf = move.from.charCodeAt(0) - 97;
    if (Math.abs(kf - pf) <= 1 && Math.abs(Number(move.to[1]) - Number(move.from[1])) === 2) {
      return true;
    }
    if (color === 'w' && kSq === 'g1' && move.from === 'f2' && move.to === 'f4') return true;
    if (color === 'b' && kSq === 'g8' && move.from === 'f7' && move.to === 'f5') return true;
  }
  return false;
}

export function getActivePlan(chess, color, entry = null) {
  const phase = detectGamePhase(chess);
  const opp = color === 'w' ? 'b' : 'w';
  const normTitle = normalize(`${entry?.family || ''} ${entry?.title || ''}`);
  const eco = String(entry?.eco || '').toUpperCase();
  const undev = countUndevelopedMinors(chess, color);
  const castled = isKingCastled(chess, color);
  const canCastle = canStillCastle(chess.fen(), color);
  const oppCastled = isKingCastled(chess, opp);
  const passed = findPassedPawns(chess, color);

  if (phase === 'endgame') {
    if (passed.length) {
      return {
        phase: 'Final',
        title: 'Avançar peão passado e ativar o rei',
        detail: `Você tem peão passado em ${passed.join(', ')}. No final, centralize o rei e use suas torres/peças para apoiar o avanço rumo à promoção.`
      };
    }
    return {
      phase: 'Final',
      title: 'Centralizar o rei e criar peão passado',
      detail: 'Sem damas no tabuleiro, o rei vira peça ativa: traga-o para o centro, ataque peões isolados e procure criar um peão passado.'
    };
  }

  // Verified urgent opening priorities
  const familyTag = entry?.family ? ` · ${entry.family}` : '';
  if (undev >= 2 && !castled && canCastle) {
    return {
      phase: (phase === 'opening' ? 'Abertura' : 'Transição') + familyTag,
      title: 'Completar desenvolvimento e fazer o roque',
      detail: `Você ainda tem ${undev} peças menores na fileira inicial. Desenvolva-as para casas ativas e proteja o rei com o roque antes de lançar ataques.`
    };
  }

  if (!castled && canCastle && undev <= 1) {
    return {
      phase: (phase === 'opening' ? 'Abertura' : 'Meio-jogo') + familyTag,
      title: 'Colocar o rei em segurança com o roque',
      detail: 'Suas peças menores já estão saindo — fazer o roque agora protege o rei e coloca a torre no jogo.'
    };
  }

  // Opening-specific verified plans (always checking actual board!)
  if (normTitle.includes('italiana') || eco === 'C50' || eco === 'C53' || eco === 'C54') {
    if (color === 'w') {
      const hasC2 = chess.get('c2')?.type === 'p' && chess.get('c2')?.color === 'w';
      const hasD2 = chess.get('d2')?.type === 'p' && chess.get('d2')?.color === 'w';
      if (hasC2 && hasD2) {
        return {
          phase: 'Meio-jogo · Italiana',
          title: 'Preparar o centro com c3 e d4',
          detail: 'Na Italiana, o plano clássico das Brancas é conectar as torres, preparar c3 + d4 para ganhar espaço no centro e pressionar a ala do rei.'
        };
      }
      return {
        phase: 'Meio-jogo · Italiana',
        title: 'Coordenar peças no centro e mirar f7/ala do rei',
        detail: 'Mantenha o centro apoiado, ative as torres nas colunas centrais (d/e) e procure casas ativas para os cavalos e bispos.'
      };
    }
    return {
      phase: 'Meio-jogo · Italiana',
      title: 'Consolidar e5 e buscar contrajogo com d5 ou ala da dama',
      detail: 'De Pretas na Italiana, proteja bem o centro em e5, complete o desenvolvimento e procure igualar com a ruptura d5 quando o rei estiver seguro.'
    };
  }

  if (normTitle.includes('siciliana') || /^B[2-9]/.test(eco)) {
    const cStatus = getFilePawnStatus(chess, 'c', color);
    if (color === 'b') {
      return {
        phase: 'Meio-jogo · Siciliana',
        title: cStatus !== 'closed' ? 'Explorar a coluna c e o contrajogo na ala da dama' : 'Ativar peças e disputar o centro em d4/d5',
        detail: cStatus !== 'closed'
          ? 'A coluna c sem seu peão é o corredor natural das Pretas: coloque uma torre em c8, dispute d4 e prepare contrajogo na ala da dama.'
          : 'Desenvolva rapidamente as peças, proteja o rei e prepare a ruptura central d5 ou expansão na ala da dama.'
      };
    }
    return {
      phase: 'Meio-jogo · Siciliana',
      title: 'Aproveitar espaço central e atividade de peças',
      detail: 'De Brancas contra a Siciliana, controle casas centrais como d5, proteja o rei e coordene peças para pressionar antes do contrajogo preto na coluna c.'
    };
  }

  if (normTitle.includes('londres') || normTitle.includes('london') || eco === 'D02') {
    const hasE5White = chess.get('e5')?.color === 'w';
    return {
      phase: 'Meio-jogo · Londres',
      title: color === 'w'
        ? (hasE5White ? 'Sustentar o posto avançado em e5' : 'Controlar a casa e5 e ativar a ala do rei')
        : 'Pressionar o centro branco com c5 e disputar e5',
      detail: color === 'w'
        ? 'No Sistema Londres, a estrutura firme em d4 apoia um cavalo em e5 e facilita a transição para ataque na ala do rei ou ruptura em c4/e4.'
        : 'Contra o Sistema Londres, desafie a pirâmide central com c5, desenvolva o cavalo de c6 e evite que as Brancas dominem e5 sem luta.'
    };
  }

  if (normTitle.includes('caro-kann') || /^B1/.test(eco)) {
    return {
      phase: 'Meio-jogo · Caro-Kann',
      title: color === 'b' ? 'Manter estrutura sólida e romper com c5 ou e5' : 'Usar vantagem de espaço com desenvolvimento rápido',
      detail: color === 'b'
        ? 'Na Caro-Kann, sua estrutura é muito resistente: complete o desenvolvimento e prepare a ruptura c5 para desafiar o centro branco.'
        : 'Contra a Caro-Kann, mantenha o espaço central, desenvolva rápido e evite simplificações que facilitem o final para as Pretas.'
    };
  }

  if (normTitle.includes('francesa') || /^C0|^C1/.test(eco)) {
    return {
      phase: 'Meio-jogo · Francesa',
      title: color === 'b' ? 'Atacar a base central em d4 com c5' : 'Defender d4 e ganhar espaço na ala do rei',
      detail: color === 'b'
        ? 'Na Francesa, o contra-ataque clássico das Pretas mira o peão branco de d4 (com c5, Cc6 e Db6) enquanto ativa o bispo de casas claras.'
        : 'Contra a Francesa, mantenha o centro bem apoiado, desenvolva com harmonia e aproveite o espaço extra na ala do rei.'
    };
  }

  if (normTitle.includes('espanhola') || normTitle.includes('ruy') || /^C6|^C7|^C8|^C9/.test(eco)) {
    return {
      phase: 'Meio-jogo · Espanhola',
      title: color === 'w' ? 'Pressionar o centro e preparar c3 + d4' : 'Desenvolver com calma e aliviar a pressão sobre e5',
      detail: color === 'w'
        ? 'Na Espanhola, a pressão é de longo prazo: conecte as torres, apoie e4 com Te1 e prepare o ganho de espaço central.'
        : 'De Pretas na Espanhola, mantenha e5 sólido, coloque o rei em segurança e busque peças ativas nas diagonais abertas.'
    };
  }

  if (normTitle.includes('gambito da dama') || normTitle.includes('eslava') || /^D[1-5]/.test(eco)) {
    return {
      phase: 'Meio-jogo · Estrutura de d4',
      title: color === 'w' ? 'Pressionar a coluna c e lutar por e4' : 'Ativar o bispo de c8 e liberar o centro com c5 ou e5',
      detail: color === 'w'
        ? 'Em estruturas de Gambito da Dama, as torres brancas brilham nas colunas c e d enquanto preparam o avanço central ou pressão na ala da dama.'
        : 'Complete o desenvolvimento sem prender o bispo de casas claras e prepare a ruptura libertadora c5 ou e5.'
    };
  }

  if (normTitle.includes('india do rei') || /^E[6-9]/.test(eco)) {
    return {
      phase: 'Meio-jogo · Índia do Rei',
      title: color === 'b' ? 'Ativar o bispo em g7 e contra-atacar com e5 ou c5' : 'Consolidar o centro e avançar na ala da dama',
      detail: color === 'b'
        ? 'Na Índia do Rei, o bispo na grande diagonal h8-a1 é sua arma principal: proteja o rei e prepare a ruptura central.'
        : 'De Brancas contra a Índia do Rei, segure o centro firme e procure iniciativa na ala da dama com c5 e torres nas colunas abertas.'
    };
  }

  if (!oppCastled && canStillCastle(chess.fen(), opp)) {
    return {
      phase: 'Meio-jogo',
      title: 'Abrir linhas contra o rei adversário ainda no centro',
      detail: 'O rei adversário ainda não fez o roque. Ative suas torres nas colunas centrais e mantenha pressão antes que ele consiga se proteger.'
    };
  }

  if (!areRooksConnected(chess, color) && undev === 0) {
    return {
      phase: 'Meio-jogo',
      title: 'Conectar as torres e ativá-las em colunas úteis',
      detail: 'Suas peças menores já estão desenvolvidas. Posicione a dama com segurança para conectar as torres e levá-las às colunas centrais ou abertas.'
    };
  }

  return {
    phase: 'Meio-jogo',
    title: 'Melhorar a peça menos ativa e vigiar ameaças',
    detail: 'Antes de cada lance, cheque se alguma peça sua está sem defesa, procure alvos no campo adversário e ative a peça que menos participa do jogo.'
  };
}

function clampEvalForLoss(cp) {
  if (Math.abs(cp) > 9000) return cp;
  // Softly compress extreme non-mate advantages (> 500 cp) so +700 -> +550 is not mislabeled as a blunder
  const abs = Math.abs(cp);
  if (abs <= 500) return cp;
  return Math.sign(cp) * (500 + (abs - 500) * 0.25);
}

export function classifyEvaluation(beforeEval, afterEval, playerColor, playedUci) {
  if (!beforeEval || !afterEval) {
    return {
      verdict: 'good',
      cpLoss: 0,
      scoreBefore: 0,
      scoreAfter: 0,
      missedMate: false,
      allowedMate: false
    };
  }

  const sign = playerColor === 'w' ? 1 : -1;
  const rawBefore = sign * beforeEval.cp;
  const rawAfter = sign * afterEval.cp;
  const missedMate = rawBefore > 9000 && rawAfter <= 9000;
  const allowedMate = rawAfter < -9000 && rawBefore >= -9000;

  if (allowedMate) {
    return {
      verdict: 'blunder',
      cpLoss: 900,
      scoreBefore: rawBefore,
      scoreAfter: rawAfter,
      missedMate,
      allowedMate
    };
  }

  if (playedUci && beforeEval.move && playedUci === beforeEval.move) {
    return {
      verdict: 'best',
      cpLoss: 0,
      scoreBefore: rawBefore,
      scoreAfter: rawAfter,
      missedMate: false,
      allowedMate: false
    };
  }

  if (missedMate) {
    return {
      verdict: rawAfter >= 350 ? 'inaccuracy' : 'mistake',
      cpLoss: rawAfter >= 350 ? 90 : 210,
      scoreBefore: rawBefore,
      scoreAfter: rawAfter,
      missedMate: true,
      allowedMate: false
    };
  }

  const effBefore = clampEvalForLoss(rawBefore);
  const effAfter = clampEvalForLoss(rawAfter);
  const cpLoss = Math.max(0, Math.round(effBefore - effAfter));

  let verdict = 'best';
  if (cpLoss > 240) verdict = 'blunder';
  else if (cpLoss > 125) verdict = 'mistake';
  else if (cpLoss > 55) verdict = 'inaccuracy';
  else if (cpLoss > 20) verdict = 'good';

  return {
    verdict,
    cpLoss,
    scoreBefore: rawBefore,
    scoreAfter: rawAfter,
    missedMate,
    allowedMate
  };
}

export function describeEvalStatus(cpWhitePerspective, playerColor) {
  if (typeof cpWhitePerspective !== 'number' || !Number.isFinite(cpWhitePerspective)) {
    return { label: 'Avaliando…', tone: 'neutral', pawnsText: '' };
  }
  const score = (playerColor === 'w' ? 1 : -1) * cpWhitePerspective;
  if (score > 9000) return { label: 'Mate a seu favor!', tone: 'good', pawnsText: 'Mate' };
  if (score < -9000) return { label: 'Perigo de mate', tone: 'danger', pawnsText: 'Mate contra' };

  const pawns = (Math.abs(score) / 100).toFixed(1).replace('.', ',');
  const signChar = score >= 0 ? '+' : '-';
  if (score >= 220) return { label: 'Vantagem clara sua', tone: 'good', pawnsText: `${signChar}${pawns}` };
  if (score >= 70) return { label: 'Pequena vantagem sua', tone: 'good', pawnsText: `${signChar}${pawns}` };
  if (score > -70) return { label: 'Posição equilibrada', tone: 'neutral', pawnsText: `${signChar}${pawns}` };
  if (score > -220) return { label: 'Adversário um pouco melhor', tone: 'warn', pawnsText: `${signChar}${pawns}` };
  return { label: 'Adversário com vantagem', tone: 'danger', pawnsText: `${signChar}${pawns}` };
}

function describeVerifiedMoveBenefits(chessBefore, chessAfter, move, { hideSquares = false, entry = null } = {}) {
  const facts = [];
  const color = move.color;
  const actor = pieceLabel(move.piece);
  const homeRank = color === 'w' ? '1' : '8';
  const moverFinalPiece = move.promotion || move.piece;

  if (chessAfter.isCheckmate()) {
    facts.push({ cat: 'tactics', text: `Aplica xeque-mate imediato com ${actor}!` });
    return facts;
  }

  const moveFlags = String(move.flags || '');
  if (moveFlags.includes('k') || moveFlags.includes('q') || move.san.startsWith('O-O')) {
    facts.push({
      cat: 'safety',
      text: 'Faz o roque: coloca o rei em abrigo e traz a torre para o jogo.'
    });
  }

  if (move.promotion) {
    facts.push({
      cat: 'tactics',
      text: `Promove o peão para ${pieceLabel(move.promotion, true)}, ganhando grande vantagem material.`
    });
  }

  if (move.captured) {
    const capLabel = pieceLabel(move.captured, true);
    const defenders = getAttackersOfSquare(chessAfter, move.to, color === 'w' ? 'b' : 'w');
    const isFree = defenders.length === 0;
    if (chessAfter.inCheck()) {
      facts.push({
        cat: 'tactics',
        text: `Captura ${capLabel}${hideSquares ? '' : ` em ${move.to}`} com xeque, ganhando tempo sobre o rei adversário.`
      });
    } else if (isFree) {
      facts.push({
        cat: 'tactics',
        text: `Captura ${capLabel} sem defesa${hideSquares ? '' : ` em ${move.to}`}.`
      });
    } else {
      facts.push({
        cat: 'tactics',
        text: `Captura ${capLabel}${hideSquares ? '' : ` em ${move.to}`}, alterando a estrutura e abrindo linhas.`
      });
    }
  } else if (chessAfter.inCheck()) {
    facts.push({
      cat: 'tactics',
      text: `Dá xeque com ${actor}, forçando o adversário a reagir imediatamente.`
    });
  }

  // Saved own hanging piece or defended hanging ally
  const { savedSelf, defendedAlly } = checkSavedOrDefended(chessBefore, chessAfter, move);
  if (savedSelf) {
    facts.push({
      cat: 'safety',
      text: hideSquares
        ? `Tira ${pieceLabel(savedSelf.piece)} de uma casa ameaçada para um lugar seguro.`
        : `Salva ${pieceLabel(savedSelf.piece)} que estava atacado em ${savedSelf.from}, levando-o com segurança para ${savedSelf.to}.`
    });
  }
  if (defendedAlly) {
    facts.push({
      cat: 'safety',
      text: hideSquares
        ? `Reforça a proteção de uma peça sua que estava sem defesa.`
        : `Protege ${pieceLabel(defendedAlly.piece)} em ${defendedAlly.square}, que estava sob ameaça.`
    });
  }

  // New concrete attacks / fork created
  const created = findCreatedAttacks(chessBefore, chessAfter, move);
  if (created.isFork && created.highTargets.length >= 2) {
    const t1 = created.highTargets[0];
    const t2 = created.highTargets[1];
    facts.push({
      cat: 'tactics',
      text: hideSquares
        ? 'Cria um ataque duplo contra duas peças adversárias ao mesmo tempo!'
        : `Cria um ataque duplo contra ${pieceLabel(t1.type)} em ${t1.square} e ${pieceLabel(t2.type)} em ${t2.square}!`
    });
  } else if (created.targets.length > 0 && !chessAfter.inCheck()) {
    const top = created.targets[0];
    if (top.undefended) {
      facts.push({
        cat: 'tactics',
        text: hideSquares
          ? `Passa a ameaçar ${pieceLabel(top.type, true)} sem proteção do adversário.`
          : `Passa a atacar ${pieceLabel(top.type)} sem defesa em ${top.square}.`
      });
    } else if (top.higherValue) {
      facts.push({
        cat: 'tactics',
        text: hideSquares
          ? `Ataca ${pieceLabel(top.type, true)} adversária, ganhando tempo.`
          : `Ataca ${pieceLabel(top.type)} adversária em ${top.square}, obrigando o oponente a reagir.`
      });
    }
  }

  // Development
  if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === homeRank) {
    const remaining = countUndevelopedMinors(chessAfter, color);
    const remBit = remaining === 0
      ? ' — todas as suas peças menores já saíram da fileira inicial!'
      : remaining === 1
        ? ' (falta só 1 peça menor sair da fileira inicial).'
        : '.';
    facts.push({
      cat: 'development',
      text: hideSquares
        ? `Desenvolve ${actor} da fileira inicial para uma casa ativa${remBit}`
        : `Desenvolve ${actor} da fileira inicial para ${move.to}${remBit}`
    });
  }

  // Connected rooks
  if (!areRooksConnected(chessBefore, color) && areRooksConnected(chessAfter, color)) {
    facts.push({
      cat: 'development',
      text: 'Conecta suas duas torres na primeira fileira, completando o desenvolvimento.'
    });
  }

  // Rook to open or semi-open file
  if (move.piece === 'r' && move.from[0] !== move.to[0]) {
    const fStatus = getFilePawnStatus(chessAfter, move.to[0], color);
    if (fStatus === 'open') {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? 'Ativa a torre em uma coluna aberta sem peões.'
          : `Coloca a torre na coluna aberta ${move.to[0]}, onde ela ganha grande alcance.`
      });
    } else if (fStatus === 'semi-open') {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? 'Posiciona a torre em uma coluna semiaberta pressionando a posição adversária.'
          : `Ativa a torre na coluna semiaberta ${move.to[0]}, pressionando o campo adversário.`
      });
    }
  }

  // Center control (verified geometrically on chessAfter!)
  const attackedCenter = getPieceAttacksOnBoard(chessAfter, move.to).filter(sq => CENTER_SQUARES.has(sq));
  if (move.piece === 'p' && CENTER_SQUARES.has(move.to)) {
    facts.push({
      cat: 'center',
      text: hideSquares
        ? 'Ocupa diretamente o centro com um peão e abre linhas para suas peças.'
        : `Ocupa o centro em ${move.to}${attackedCenter.length ? ` e controla ${attackedCenter.join(' e ')}` : ''}.`
    });
  } else if (attackedCenter.length > 0 && moverFinalPiece !== 'k') {
    facts.push({
      cat: 'center',
      text: hideSquares
        ? `Aumenta o controle de ${actor} sobre casas centrais.`
        : `Reforça o controle sobre ${attackedCenter.length === 1 ? 'a casa central' : 'as casas centrais'} ${attackedCenter.join(' e ')}.`
    });
  } else if (move.piece === 'p' && ['c4', 'c5', 'f4', 'f5'].includes(move.to)) {
    facts.push({
      cat: 'plan',
      text: hideSquares
        ? 'Usa um peão lateral para disputar espaço e desafiar o centro adversário.'
        : `Avança o peão para ${move.to} para ganhar espaço e pressionar o centro pela lateral.`
    });
  } else if (move.piece === 'p' && ['g3', 'b3', 'g6', 'b6'].includes(move.to)) {
    facts.push({
      cat: 'plan',
      text: 'Prepara espaço para o bispo atuar na grande diagonal (fianchetto).'
    });
  }

  // Endgame king activation / passed pawn push
  const phase = detectGamePhase(chessAfter);
  if (phase === 'endgame') {
    if (move.piece === 'k' && EXTENDED_CENTER.has(move.to)) {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? 'Ativa o rei em direção ao centro, fundamental no final.'
          : `Traz o rei para o centro em ${move.to}, papel decisivo no final.`
      });
    }
    if (move.piece === 'p' && findPassedPawns(chessAfter, color).includes(move.to)) {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? 'Avança seu peão passado rumo à promoção.'
          : `Avança o peão passado em ${move.to} aproximando-o da promoção.`
      });
    }
  }

  // Fallback verified from actual board state (never generic fluff)
  if (!facts.length) {
    if (chessBefore.inCheck()) {
      facts.push({
        cat: 'safety',
        text: hideSquares
          ? `Tira o rei do xeque mantendo suas peças coordenadas.`
          : `Resolve o xeque com ${actor} em ${move.to} mantendo a posição organizada.`
      });
    } else if (move.piece === 'q') {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? 'Reposiciona a dama para uma casa mais segura e coordenada.'
          : `Melhora a colocação da dama em ${move.to} para coordenar suas peças.`
      });
    } else if (move.piece === 'p') {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? 'Ajusta a estrutura de peões para ganhar espaço ou restringir o adversário.'
          : `Avança o peão para ${move.to}, apoiando a estrutura${entry?.family ? ` na ${entry.family}` : ''}.`
      });
    } else {
      facts.push({
        cat: 'plan',
        text: hideSquares
          ? `Reposiciona ${actor} para uma casa mais útil na partida.`
          : `Reposiciona ${actor} de ${move.from} para ${move.to}, buscando mais atividade.`
      });
    }
  }

  return facts;
}

function orderFactsForTeacher(facts, profile) {
  const order = profile.priorityOrder || ['safety', 'tactics', 'development', 'center', 'plan'];
  return [...facts].sort((a, b) => {
    const ia = order.indexOf(a.cat);
    const ib = order.indexOf(b.cat);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function buildErrorReasons(chessBefore, chessAfter, playedMove, bestMoveObj, refutationObj, threat, classification, notationMode, ply) {
  const reasons = [];
  const playedPieceName = PIECE_META[playedMove.piece]?.name || 'peça';

  if (threat && threat.kind === 'mate') {
    const rText = formatMoveText(threat.reply, notationMode, { ply: ply + 1 });
    const rHtml = formatMoveHtml(threat.reply, notationMode, { ply: ply + 1 });
    reasons.push({
      text: `Permite xeque-mate imediato com ${rText} (${threat.reply.from} → ${threat.reply.to}).`,
      html: `Permite xeque-mate imediato com ${rHtml} (${esc(threat.reply.from)} → ${esc(threat.reply.to)}).`
    });
  } else if (classification.allowedMate && refutationObj) {
    const rText = formatMoveText(refutationObj, notationMode, { ply: ply + 1 });
    const rHtml = formatMoveHtml(refutationObj, notationMode, { ply: ply + 1 });
    reasons.push({
      text: `Abre uma sequência forçada de mate para o adversário começando com ${rText} (${refutationObj.from} → ${refutationObj.to}).`,
      html: `Abre uma sequência forçada de mate para o adversário começando com ${rHtml} (${esc(refutationObj.from)} → ${esc(refutationObj.to)}).`
    });
  } else if (threat && (threat.kind === 'hanging' || threat.kind === 'material')) {
    const r = threat.reply;
    const rText = formatMoveText(r, notationMode, { ply: ply + 1 });
    const rHtml = formatMoveHtml(r, notationMode, { ply: ply + 1 });
    const victimLabel = pieceLabel(threat.victim);
    if (r.to === playedMove.to && threat.hanging) {
      reasons.push({
        text: `Seu ${playedPieceName} em ${playedMove.to} ficou sem defesa: o adversário pode capturá-lo de graça com ${rText} (${r.from} → ${r.to}).`,
        html: `Seu ${esc(playedPieceName)} em ${esc(playedMove.to)} ficou sem defesa: o adversário pode capturá-lo de graça com ${rHtml} (${esc(r.from)} → ${esc(r.to)}).`
      });
    } else if (r.to === playedMove.to) {
      reasons.push({
        text: `Em ${playedMove.to}, ${victimLabel} pode ser capturado por uma peça de menor valor com ${rText} (${r.from} → ${r.to}).`,
        html: `Em ${esc(playedMove.to)}, ${esc(victimLabel)} pode ser capturado por uma peça de menor valor com ${rHtml} (${esc(r.from)} → ${esc(r.to)}).`
      });
    } else if (threat.hanging) {
      reasons.push({
        text: `Deixou ${victimLabel} em ${r.to} sem proteção — o adversário captura de graça com ${rText} (${r.from} → ${r.to}).`,
        html: `Deixou ${esc(victimLabel)} em ${esc(r.to)} sem proteção — o adversário captura de graça com ${rHtml} (${esc(r.from)} → ${esc(r.to)}).`
      });
    } else {
      reasons.push({
        text: `Permite ${rText} (${r.from} → ${r.to}), perdendo material em ${r.to}.`,
        html: `Permite ${rHtml} (${esc(r.from)} → ${esc(r.to)}), perdendo material em ${esc(r.to)}.`
      });
    }
  } else if (refutationObj) {
    const rText = formatMoveText(refutationObj, notationMode, { ply: ply + 1 });
    const rHtml = formatMoveHtml(refutationObj, notationMode, { ply: ply + 1 });
    const afterRef = new Chess(refutationObj.after);
    if (refutationObj.captured) {
      const cap = pieceLabel(refutationObj.captured, true);
      reasons.push({
        text: `O adversário responde forte com ${rText} (${refutationObj.from} → ${refutationObj.to}), capturando ${cap} e ganhando iniciativa.`,
        html: `O adversário responde forte com ${rHtml} (${esc(refutationObj.from)} → ${esc(refutationObj.to)}), capturando ${esc(cap)} e ganhando iniciativa.`
      });
    } else if (afterRef.inCheck()) {
      reasons.push({
        text: `Permite o xeque incômodo ${rText} (${refutationObj.from} → ${refutationObj.to}), tirando seu ritmo.`,
        html: `Permite o xeque incômodo ${rHtml} (${esc(refutationObj.from)} → ${esc(refutationObj.to)}), tirando seu ritmo.`
      });
    } else {
      const refCreated = findCreatedAttacks(chessAfter, afterRef, refutationObj);
      if (refCreated.targets.length > 0) {
        const tgt = refCreated.targets[0];
        reasons.push({
          text: `Permite ${rText} (${refutationObj.from} → ${refutationObj.to}), que passa a pressionar ${pieceLabel(tgt.type)} em ${tgt.square}.`,
          html: `Permite ${rHtml} (${esc(refutationObj.from)} → ${esc(refutationObj.to)}), que passa a pressionar ${esc(pieceLabel(tgt.type))} em ${esc(tgt.square)}.`
        });
      } else {
        reasons.push({
          text: `Cede iniciativa ao adversário, que ganha espaço e atividade com ${rText} (${refutationObj.from} → ${refutationObj.to}).`,
          html: `Cede iniciativa ao adversário, que ganha espaço e atividade com ${rHtml} (${esc(refutationObj.from)} → ${esc(refutationObj.to)}).`
        });
      }
    }
  }

  // Additional verified positional drawbacks
  if (checkKingShieldWeakened(chessBefore, playedMove)) {
    reasons.push({
      text: `Esse avanço de peão em ${playedMove.to} abre casas sensíveis perto do seu rei.`,
      html: `Esse avanço de peão em ${esc(playedMove.to)} abre casas sensíveis perto do seu rei.`
    });
  }

  const playedFlags = String(playedMove.flags || '');
  const lostCastleRights =
    playedMove.piece === 'k' &&
    !playedFlags.includes('k') &&
    !playedFlags.includes('q') &&
    !chessBefore.inCheck() &&
    canStillCastle(chessBefore.fen(), playedMove.color);
  if (lostCastleRights) {
    reasons.push({
      text: 'Mover o rei agora fez você perder o direito de fazer o roque e atrasou a ativação das torres.',
      html: 'Mover o rei agora fez você perder o direito de fazer o roque e atrasou a ativação das torres.'
    });
  }

  if (playedMove.piece === 'n' && ['a3', 'h3', 'a6', 'h6'].includes(playedMove.to) && !playedMove.captured) {
    reasons.push({
      text: `O cavalo na borda (${playedMove.to}) controla poucas casas centrais.`,
      html: `O cavalo na borda (${esc(playedMove.to)}) controla poucas casas centrais.`
    });
  }

  if (classification.missedMate && bestMoveObj) {
    const bText = formatMoveText(bestMoveObj, notationMode, { ply });
    const bHtml = formatMoveHtml(bestMoveObj, notationMode, { ply });
    reasons.push({
      text: `Você tinha uma sequência vencedora de mate começando com ${bText}!`,
      html: `Você tinha uma sequência vencedora de mate começando com ${bHtml}!`
    });
  } else if (bestMoveObj?.captured && !playedMove.captured) {
    const cap = pieceLabel(bestMoveObj.captured, true);
    const bText = formatMoveText(bestMoveObj, notationMode, { ply });
    const bHtml = formatMoveHtml(bestMoveObj, notationMode, { ply });
    reasons.push({
      text: `Deixou passar a chance de capturar ${cap} com ${bText}.`,
      html: `Deixou passar a chance de capturar ${esc(cap)} com ${bHtml}.`
    });
  }

  return reasons;
}

export function analyzeContinuationPlayerMove({
  fenBefore,
  playedMove,
  beforeEval,
  afterEval,
  teacher,
  entry,
  notationMode = 'beginner',
  ply = 0
}) {
  const mode = normalizeNotationMode(notationMode);
  const profile = getTeacherProfile(teacher);
  const chessBefore = new Chess(fenBefore);
  const chessAfter = new Chess(playedMove.after);
  const playedUci = playedMove.from + playedMove.to + (playedMove.promotion || '');

  const classification = classifyEvaluation(beforeEval, afterEval, playedMove.color, playedUci);
  const threat = chessAfter.isGameOver() ? null : findVerifiedThreatsOnTurn(playedMove.after);

  // If offline tactical threat proves immediate mate or free loss of >= 2 pawns, never mask it as "best/good"
  if (threat && threat.kind === 'mate' && classification.verdict !== 'blunder') {
    classification.verdict = 'blunder';
    classification.allowedMate = true;
  } else if (threat && threat.hanging && threat.netLoss >= 3 && (classification.verdict === 'best' || classification.verdict === 'good')) {
    classification.verdict = 'blunder';
  }

  let bestMoveObj = null;
  if (beforeEval?.move) {
    const bestObj = uciToMoveObj(beforeEval.move);
    if (bestObj) {
      try {
        bestMoveObj = new Chess(fenBefore).move(bestObj);
      } catch {
        bestMoveObj = null;
      }
    }
  }

  let refutationObj = null;
  if (afterEval?.move && !chessAfter.isGameOver()) {
    const refObj = uciToMoveObj(afterEval.move);
    if (refObj) {
      try {
        refutationObj = new Chess(playedMove.after).move(refObj);
      } catch {
        refutationObj = null;
      }
    }
  }
  if (!refutationObj && threat?.reply) {
    refutationObj = threat.reply;
  }

  const verdictMeta = {
    best: { pill: '✓ Excelente lance', tone: 'tone-success', pillClass: 'success' },
    good: { pill: '✓ Bom lance', tone: 'tone-success', pillClass: 'success' },
    inaccuracy: { pill: '⚡ Imprecisão', tone: 'tone-warn', pillClass: 'warn' },
    mistake: { pill: '⚠ Erro — vale revisar', tone: 'tone-warn', pillClass: 'warn' },
    blunder: { pill: '⛔ Erro grave — revise', tone: 'tone-danger', pillClass: 'danger' }
  }[classification.verdict];

  const lead = pickVariant(profile.verdictLead[classification.verdict], ply + playedMove.to.charCodeAt(0));
  const moveHtml = formatMoveHtml(playedMove, mode, { ply });
  const moveText = formatMoveText(playedMove, mode, { ply });
  const isReviewNeeded = !chessAfter.isGameOver() && ['inaccuracy', 'mistake', 'blunder'].includes(classification.verdict);

  const positiveFacts = orderFactsForTeacher(
    describeVerifiedMoveBenefits(chessBefore, chessAfter, playedMove, { hideSquares: false, entry }),
    profile
  );

  const bullets = [];
  let alternativeText = '';
  let alternativeHtml = '';
  let threatText = '';
  let threatHtml = '';

  if (isReviewNeeded) {
    const errReasons = buildErrorReasons(
      chessBefore,
      chessAfter,
      playedMove,
      bestMoveObj,
      refutationObj,
      threat,
      classification,
      mode,
      ply
    );
    for (const r of errReasons.slice(0, 3)) {
      bullets.push(r);
    }

    if (refutationObj) {
      const rText = formatMoveText(refutationObj, mode, { ply: ply + 1 });
      const rHtml = formatMoveHtml(refutationObj, mode, { ply: ply + 1 });
      const pawnsLoss = classification.cpLoss >= 45
        ? ` (queda de ~${(classification.cpLoss / 100).toFixed(1).replace('.', ',')} peões)`
        : '';
      threatText = `Resposta forte do adversário: ${rText} (${refutationObj.from} → ${refutationObj.to})${pawnsLoss}.`;
      threatHtml = `Resposta forte do adversário: ${rHtml} (${esc(refutationObj.from)} → ${esc(refutationObj.to)})${esc(pawnsLoss)}.`;
    }

    if (bestMoveObj && (bestMoveObj.from + bestMoveObj.to + (bestMoveObj.promotion || '')) !== playedUci) {
      const bestAfter = new Chess(bestMoveObj.after);
      const bestBenefits = orderFactsForTeacher(
        describeVerifiedMoveBenefits(chessBefore, bestAfter, bestMoveObj, { hideSquares: false, entry }),
        profile
      );
      const bestWhy = bestBenefits[0]?.text || 'mantém suas peças coordenadas e a posição equilibrada.';
      const bText = formatMoveText(bestMoveObj, mode, { ply });
      const bHtml = formatMoveHtml(bestMoveObj, mode, { ply });
      alternativeText = `Alternativa recomendada: ${bText} (${bestMoveObj.from} → ${bestMoveObj.to}) — ${bestWhy}`;
      alternativeHtml = `Alternativa recomendada: ${bHtml} (${esc(bestMoveObj.from)} → ${esc(bestMoveObj.to)}) — ${esc(bestWhy)}`;
    }
  } else {
    for (const f of positiveFacts.slice(0, 2)) {
      bullets.push({ text: f.text, html: esc(f.text) });
    }
    if (classification.verdict === 'good' && bestMoveObj && classification.cpLoss >= 30 && (bestMoveObj.from + bestMoveObj.to) !== (playedMove.from + playedMove.to)) {
      const bText = formatMoveText(bestMoveObj, mode, { ply });
      const bHtml = formatMoveHtml(bestMoveObj, mode, { ply });
      alternativeText = `Outra ideia forte aqui era ${bText}.`;
      alternativeHtml = `Outra ideia forte aqui era ${bHtml}.`;
    }
  }

  const evalStatus = describeEvalStatus(afterEval?.cp, playedMove.color);

  return {
    verdict: classification.verdict,
    isReviewNeeded,
    pill: verdictMeta.pill,
    pillClass: verdictMeta.pillClass,
    tone: verdictMeta.tone,
    lead,
    moveText,
    moveHtml,
    bullets,
    threatText,
    threatHtml,
    alternativeText,
    alternativeHtml,
    bestMoveObj,
    refutationObj,
    threatReply: threat?.reply || null,
    cpLoss: classification.cpLoss,
    evalStatus
  };
}

export function analyzeContinuationOpponentMove({
  fenBefore,
  botMove,
  playerColor,
  teacher,
  entry,
  notationMode = 'beginner',
  ply = 0
}) {
  const mode = normalizeNotationMode(notationMode);
  const profile = getTeacherProfile(teacher);
  const chessBefore = new Chess(fenBefore);
  const chessAfter = new Chess(botMove.after);

  const lead = pickVariant(profile.botLead, ply + botMove.to.charCodeAt(0));
  const moveText = formatMoveText(botMove, mode, { ply });
  const moveHtml = formatMoveHtml(botMove, mode, { ply });
  const info = describeMove(botMove, { ply });
  const originPart = mode !== 'advanced' && info.originShort ? ` (${info.originShort})` : '';

  const bullets = [];
  const shapes = [];

  if (chessAfter.isCheckmate()) {
    bullets.push({
      text: 'O adversário encontrou xeque-mate com esse lance.',
      html: 'O adversário encontrou xeque-mate com esse lance.'
    });
  } else if (chessAfter.inCheck()) {
    bullets.push({
      text: 'Seu rei está em xeque! Você precisa sair do xeque movendo o rei, bloqueando ou capturando a peça atacante.',
      html: '<strong>Seu rei está em xeque!</strong> Você precisa sair do xeque movendo o rei, bloqueando ou capturando a peça atacante.'
    });
    const kSq = getKingSquare(chessAfter, playerColor);
    if (kSq) shapes.push({ orig: botMove.to, dest: kSq, brush: 'red' });
  } else {
    // Check if the bot's move created concrete attacks on player's pieces
    const created = findCreatedAttacks(chessBefore, chessAfter, botMove);
    const playerHanging = findHangingPiecesFor(chessAfter, playerColor);
    const playerOpportunity = findVerifiedThreatsOnTurn(botMove.after);

    if (botMove.captured) {
      const cap = pieceLabel(botMove.captured, true);
      bullets.push({
        text: `O adversário capturou ${cap} em ${botMove.to}. Confira se vale recapturar ou responder de forma mais ativa.`,
        html: `O adversário capturou ${esc(cap)} em ${esc(botMove.to)}. Confira se vale recapturar ou responder de forma mais ativa.`
      });
    }

    if (playerOpportunity && playerOpportunity.kind === 'mate') {
      bullets.push({
        text: 'Atenção: o adversário abriu brecha para xeque-mate imediato — procure o golpe decisivo!',
        html: '<strong>Oportunidade:</strong> o adversário abriu brecha para xeque-mate imediato — procure o golpe decisivo!'
      });
    } else if (playerOpportunity && playerOpportunity.hanging && playerOpportunity.reply.to === botMove.to) {
      const msg = `Oportunidade: o adversário deixou ${pieceLabel(botMove.piece)} em ${botMove.to} sem proteção — veja se pode capturá-lo!`;
      bullets.push({ text: msg, html: esc(msg) });
    }

    if (playerHanging.length > 0) {
      const topH = playerHanging[0];
      const msg = topH.undefended
        ? `Atenção: ${pieceLabel(topH.type)} seu em ${topH.square} ficou sem defesa contra ${pieceLabel(topH.attacker.type)} em ${topH.attacker.square}!`
        : `Atenção: ${pieceLabel(topH.type)} seu em ${topH.square} está atacado por ${pieceLabel(topH.attacker.type)} em ${topH.attacker.square}.`;
      bullets.push({ text: msg, html: esc(msg) });
      shapes.push({ orig: topH.attacker.square, dest: topH.square, brush: 'red' });
    } else if (created.targets.length > 0) {
      const tgt = created.targets[0];
      const msg = `Ele passou a pressionar ${pieceLabel(tgt.type)} em ${tgt.square} — mantenha essa peça protegida.`;
      bullets.push({ text: msg, html: esc(msg) });
      shapes.push({ orig: botMove.to, dest: tgt.square, brush: 'yellow' });
    }

    // Explain strategic intent of bot move concretely
    const botBenefits = describeVerifiedMoveBenefits(chessBefore, chessAfter, botMove, { hideSquares: false, entry });
    const strategicFact = botBenefits.find(f => !bullets.some(b => b.text === f.text));
    if (strategicFact && bullets.length < 2) {
      const text = `Ideia do adversário: ${strategicFact.text.charAt(0).toLowerCase()}${strategicFact.text.slice(1)}`;
      bullets.push({ text, html: esc(text) });
    }
  }

  return {
    lead,
    moveText,
    moveHtml,
    originPart,
    bullets,
    shapes,
    summaryText: `${lead} ${moveText}${originPart}. ${bullets.map(b => b.text).join(' ')}`.trim()
  };
}

export function buildContinuationHint({
  fenBefore,
  bestMoveUci,
  level = 1,
  teacher,
  entry,
  notationMode = 'beginner',
  ply = 0
}) {
  const mode = normalizeNotationMode(notationMode);
  const profile = getTeacherProfile(teacher);
  const chessBefore = new Chess(fenBefore);
  const moveObj = uciToMoveObj(bestMoveUci);
  if (!moveObj) return null;

  let bestMove = null;
  try {
    bestMove = new Chess(fenBefore).move(moveObj);
  } catch {
    return null;
  }
  if (!bestMove) return null;

  const chessAfter = new Chess(bestMove.after);
  const hiddenFacts = orderFactsForTeacher(
    describeVerifiedMoveBenefits(chessBefore, chessAfter, bestMove, { hideSquares: true, entry }),
    profile
  );
  const fullFacts = orderFactsForTeacher(
    describeVerifiedMoveBenefits(chessBefore, chessAfter, bestMove, { hideSquares: false, entry }),
    profile
  );
  const conceptNoSq = hiddenFacts[0]?.text || 'Melhore a coordenação das suas peças mantendo o rei seguro.';
  const conceptFull = fullFacts[0]?.text || conceptNoSq;
  const actor = pieceLabel(bestMove.piece);

  if (level === 1) {
    const text = `${profile.hintPrefix[1]} ${conceptNoSq}`;
    return {
      level: 1,
      title: 'Dica 1 de 3 · Ideia do lance',
      text,
      html: `<p>${esc(text)}</p>`,
      shapes: []
    };
  }

  if (level === 2) {
    const originCtx = `coluna ${bestMove.from[0]}, fileira ${bestMove.from[1]}`;
    const text = `${profile.hintPrefix[2]} observe ${actor} em ${bestMove.from} (${originCtx}). ${conceptNoSq}`;
    return {
      level: 2,
      title: 'Dica 2 de 3 · Qual peça mover',
      text,
      html: `<p>${esc(text)}</p>`,
      shapes: [{ orig: bestMove.from, brush: 'yellow' }]
    };
  }

  const info = describeMove(bestMove, { ply });
  const moveText = formatMoveText(bestMove, mode, { ply });
  const moveHtml = formatMoveHtml(bestMove, mode, { ply });
  const originText = `${bestMove.from} → ${bestMove.to}`;
  const decodeHtml = mode === 'beginner' && info.tokens.length
    ? `<p class="mentor-not-decode"><strong>Como ler:</strong> ${info.tokens.map(t => `<code>${esc(t.token)}</code> ${esc(t.meaning)}`).join(' · ')}</p>`
    : '';

  return {
    level: 3,
    title: 'Dica 3 de 3 · Lance recomendado',
    text: `${profile.hintPrefix[3]} ${moveText} (${originText}). ${conceptFull}`,
    html: `<p>${esc(profile.hintPrefix[3])} ${moveHtml} (sai de <strong>${esc(originText)}</strong>). ${esc(conceptFull)}</p>${decodeHtml}`,
    shapes: [{ orig: bestMove.from, dest: bestMove.to, brush: 'green' }]
  };
}
