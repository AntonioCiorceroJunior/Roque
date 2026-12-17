import { Chess } from './node_modules/chess.js/dist/esm/chess.js';

export const NOTATION_MODES = ['beginner', 'intermediate', 'advanced'];

export const NOTATION_MODE_META = {
  beginner: {
    id: 'beginner',
    label: 'Iniciante',
    shortLabel: 'Iniciante',
    description: 'Nome por extenso em português junto com a notação internacional (SAN).'
  },
  intermediate: {
    id: 'intermediate',
    label: 'Intermediário',
    shortLabel: 'Intermediário',
    description: 'Notação internacional (SAN) com explicação ao passar o mouse ou focar.'
  },
  advanced: {
    id: 'advanced',
    label: 'Avançado (SAN)',
    shortLabel: 'SAN',
    description: 'Notação algébrica internacional padrão (SAN), compacta e direta.'
  }
};

export const PIECE_INFO = {
  p: {
    san: '',
    name: 'Peão',
    lower: 'peão',
    art: 'o',
    indef: 'um',
    english: 'Pawn',
    note: 'Sem letra antes da casa (ex.: e4, d5)'
  },
  n: {
    san: 'N',
    name: 'Cavalo',
    lower: 'cavalo',
    art: 'o',
    indef: 'um',
    english: 'Knight',
    note: 'Usa N do inglês Knight porque K fica para o Rei'
  },
  b: {
    san: 'B',
    name: 'Bispo',
    lower: 'bispo',
    art: 'o',
    indef: 'um',
    english: 'Bishop',
    note: 'Letra B de Bishop'
  },
  r: {
    san: 'R',
    name: 'Torre',
    lower: 'torre',
    art: 'a',
    indef: 'uma',
    english: 'Rook',
    note: 'Letra R de Rook'
  },
  q: {
    san: 'Q',
    name: 'Dama',
    lower: 'dama',
    art: 'a',
    indef: 'uma',
    english: 'Queen',
    note: 'Letra Q de Queen'
  },
  k: {
    san: 'K',
    name: 'Rei',
    lower: 'rei',
    art: 'o',
    indef: 'um',
    english: 'King',
    note: 'Letra K de King'
  }
};

export const NOTATION_GUIDE = {
  pieces: [
    { symbol: 'K', name: 'Rei', hint: 'King' },
    { symbol: 'Q', name: 'Dama', hint: 'Queen' },
    { symbol: 'R', name: 'Torre', hint: 'Rook' },
    { symbol: 'B', name: 'Bispo', hint: 'Bishop' },
    { symbol: 'N', name: 'Cavalo', hint: 'Knight (K é o Rei)' },
    { symbol: 'e4', name: 'Peão', hint: 'sem letra antes da casa' }
  ],
  symbols: [
    { symbol: '1.', meaning: 'Lance das Brancas (número + um ponto)' },
    { symbol: '1...', meaning: 'Lance das Pretas (número + reticências)' },
    { symbol: 'x', meaning: 'Captura (ex.: Nxd4, exd5)' },
    { symbol: 'O-O', meaning: 'Roque curto (ala do rei)' },
    { symbol: 'O-O-O', meaning: 'Roque longo (ala da dama)' },
    { symbol: '=Q', meaning: 'Promoção do peão (Dama, Torre, Bispo ou Cavalo)' },
    { symbol: '+', meaning: 'Xeque ao rei' },
    { symbol: '#', meaning: 'Xeque-mate' },
    { symbol: 'Nbd7', meaning: 'Desambiguação: coluna (b) ou fileira (1) de onde sai a peça' }
  ]
};

export function normalizeNotationMode(mode) {
  return NOTATION_MODES.includes(mode) ? mode : 'beginner';
}

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function uciToMoveObj(uci) {
  if (!uci || uci.length < 4) return null;
  const obj = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length >= 5) obj.promotion = uci[4];
  return obj;
}

export function getMoveColor(move, fallbackPly = null) {
  if (move?.color === 'w' || move?.color === 'b') return move.color;
  if (typeof move?.before === 'string') {
    const turn = move.before.trim().split(/\s+/)[1];
    if (turn === 'w' || turn === 'b') return turn;
  }
  if (typeof fallbackPly === 'number' && fallbackPly >= 0) {
    return fallbackPly % 2 === 0 ? 'w' : 'b';
  }
  return 'w';
}

export function getMoveNumber(move, fallbackPly = null) {
  if (move && typeof move.moveNumber === 'number' && move.moveNumber > 0) {
    return move.moveNumber;
  }
  if (typeof move?.before === 'string') {
    const num = parseInt(move.before.trim().split(/\s+/)[5], 10);
    if (Number.isFinite(num) && num > 0) return num;
  }
  if (typeof fallbackPly === 'number' && fallbackPly >= 0) {
    return Math.floor(fallbackPly / 2) + 1;
  }
  return 1;
}

export function formatTurnPrefix(moveNumber, color, compactBlack = false) {
  if (color === 'b') {
    return compactBlack ? '' : `${moveNumber}... `;
  }
  return `${moveNumber}. `;
}

export function parseSanDetails(move) {
  const san = String(move?.san || '').trim();
  const flags = String(move?.flags || '');
  const isMate = san.endsWith('#');
  const isCheck = !isMate && san.endsWith('+');
  const cleanSan = san.replace(/[+#!?]+$/g, '');

  const isQueensideCastle = flags.includes('q') || cleanSan === 'O-O-O' || cleanSan === '0-0-0';
  const isKingsideCastle = !isQueensideCastle && (flags.includes('k') || cleanSan === 'O-O' || cleanSan === '0-0');
  const isCastle = isKingsideCastle || isQueensideCastle;
  const isEnPassant = flags.includes('e');
  const isCapture = Boolean(move?.captured) || flags.includes('c') || isEnPassant || cleanSan.includes('x');

  const promoMatch = cleanSan.match(/=([QRBN])$/);
  const promotion = (move?.promotion || promoMatch?.[1] || '').toLowerCase() || null;

  let piece = move?.piece || 'p';
  if (!move?.piece && !isCastle) {
    const first = cleanSan[0];
    if (first && 'KQRBN'.includes(first)) piece = first.toLowerCase();
    else piece = 'p';
  }

  let disambiguation = '';
  let pawnCaptureFile = '';
  if (!isCastle) {
    if (piece === 'p') {
      const pm = cleanSan.match(/^([a-h])x[a-h][1-8]/);
      if (pm) pawnCaptureFile = pm[1];
      else if (isCapture && move?.from) pawnCaptureFile = move.from[0];
    } else {
      const m = cleanSan.match(/^[KQRBN]([a-h]?[1-8]?)x?[a-h][1-8]/);
      if (m && m[1]) disambiguation = m[1];
    }
  }

  return {
    san,
    cleanSan,
    piece,
    isCheck,
    isMate,
    isKingsideCastle,
    isQueensideCastle,
    isCastle,
    isEnPassant,
    isCapture,
    promotion,
    disambiguation,
    pawnCaptureFile
  };
}

function formatDisambiguationText(disambiguation) {
  if (!disambiguation) return '';
  if (/^[a-h][1-8]$/.test(disambiguation)) return `de ${disambiguation}`;
  if (/^[a-h]$/.test(disambiguation)) return `da coluna ${disambiguation}`;
  if (/^[1-8]$/.test(disambiguation)) return `da fileira ${disambiguation}`;
  return `de ${disambiguation}`;
}

export function buildOriginHint(move, details = parseSanDetails(move), opts = {}) {
  const color = getMoveColor(move, opts.ply);
  const colorLabel = color === 'w' ? 'Brancas' : 'Pretas';
  const pieceInfo = PIECE_INFO[details.piece] || PIECE_INFO.p;
  const from = move?.from || '';
  const to = move?.to || '';

  if (details.isKingsideCastle) {
    const rank = color === 'w' ? '1' : '8';
    return {
      short: `Rei e${rank} → g${rank}, Torre h${rank} → f${rank}`,
      sentence: `O rei das ${colorLabel} vai de e${rank} para g${rank} e a torre de h${rank} passa para f${rank}.`
    };
  }
  if (details.isQueensideCastle) {
    const rank = color === 'w' ? '1' : '8';
    return {
      short: `Rei e${rank} → c${rank}, Torre a${rank} → d${rank}`,
      sentence: `O rei das ${colorLabel} vai de e${rank} para c${rank} e a torre de a${rank} passa para d${rank}.`
    };
  }
  if (details.isEnPassant && from && to) {
    const capturedSq = `${to[0]}${from[1]}`;
    return {
      short: `${from} → ${to} (captura peão em ${capturedSq})`,
      sentence: `O peão das ${colorLabel} sai de ${from} para ${to}, capturando o peão adversário que estava em ${capturedSq}.`
    };
  }
  if (from && to) {
    return {
      short: `${from} → ${to}`,
      sentence: `${pieceInfo.art === 'a' ? 'A' : 'O'} ${pieceInfo.lower} das ${colorLabel} sai de ${from} (coluna ${from[0]}, fileira ${from[1]}) até ${to}.`
    };
  }
  return { short: '', sentence: '' };
}

export function explainMoveTokens(move, opts = {}) {
  const details = parseSanDetails(move);
  const moveNumber = opts.moveNumber || getMoveNumber(move, opts.ply);
  const color = getMoveColor(move, opts.ply);
  const colorLabel = color === 'w' ? 'Brancas' : 'Pretas';
  const parts = [];

  parts.push({
    token: color === 'w' ? `${moveNumber}.` : `${moveNumber}...`,
    meaning: color === 'w'
      ? `Lance ${moveNumber} das Brancas (ponto simples indica Brancas)`
      : `Lance ${moveNumber} das Pretas (reticências indicam Pretas)`
  });

  if (details.isKingsideCastle) {
    const rank = color === 'w' ? '1' : '8';
    parts.push({
      token: 'O-O',
      meaning: `Roque curto na ala do rei (Rei e${rank} → g${rank}, Torre h${rank} → f${rank})`
    });
  } else if (details.isQueensideCastle) {
    const rank = color === 'w' ? '1' : '8';
    parts.push({
      token: 'O-O-O',
      meaning: `Roque longo na ala da dama (Rei e${rank} → c${rank}, Torre a${rank} → d${rank})`
    });
  } else {
    if (details.piece === 'p') {
      if (details.pawnCaptureFile) {
        parts.push({
          token: details.pawnCaptureFile,
          meaning: `Peão que sai da coluna ${details.pawnCaptureFile}${move?.from ? ` (${move.from})` : ''}`
        });
      }
    } else {
      const pInfo = PIECE_INFO[details.piece] || PIECE_INFO.p;
      parts.push({
        token: pInfo.san,
        meaning: `${pInfo.name} (${pInfo.note})`
      });
      if (details.disambiguation) {
        parts.push({
          token: details.disambiguation,
          meaning: `Desambiguação: identifica ${pInfo.art} ${pInfo.lower} ${formatDisambiguationText(details.disambiguation)}${move?.from ? ` (${move.from})` : ''}`
        });
      }
    }

    if (details.isCapture) {
      const capInfo = move?.captured ? PIECE_INFO[move.captured] : null;
      parts.push({
        token: 'x',
        meaning: details.isEnPassant
          ? `Captura en passant${move?.from && move?.to ? ` (remove o peão em ${move.to[0]}${move.from[1]})` : ''}`
          : capInfo
            ? `Captura ${capInfo.indef} ${capInfo.lower}`
            : 'Captura peça adversária'
      });
    }

    if (move?.to) {
      parts.push({
        token: move.to,
        meaning: details.piece === 'p' && !details.isCapture
          ? `Peão avança para ${move.to} (sem letra = Peão; sai de ${move.from || '?'})`
          : `Casa de destino ${move.to} (coluna ${move.to[0]}, fileira ${move.to[1]})`
      });
    }

    if (details.promotion) {
      const promoInfo = PIECE_INFO[details.promotion] || PIECE_INFO.q;
      parts.push({
        token: `=${promoInfo.san}`,
        meaning: `Promoção do peão para ${promoInfo.name} (${promoInfo.english})`
      });
    }
  }

  if (details.isCheck) {
    parts.push({ token: '+', meaning: 'Dá xeque no rei adversário' });
  } else if (details.isMate) {
    parts.push({ token: '#', meaning: 'Aplica xeque-mate (fim de partida)' });
  }

  return {
    moveNumber,
    color,
    colorLabel,
    parts
  };
}

export function describeMove(move, opts = {}) {
  if (!move) {
    return {
      san: '',
      numberedSan: '',
      moveNumber: 1,
      color: 'w',
      colorLabel: 'Brancas',
      pt: '',
      beginnerText: '',
      originShort: '',
      originSentence: '',
      tooltip: '',
      ariaLabel: '',
      tokens: [],
      details: null
    };
  }

  const details = parseSanDetails(move);
  const moveNumber = opts.moveNumber || getMoveNumber(move, opts.ply);
  const color = getMoveColor(move, opts.ply);
  const colorLabel = color === 'w' ? 'Brancas' : 'Pretas';
  const numberedSan = `${formatTurnPrefix(moveNumber, color, false)}${details.san}`;
  const pieceInfo = PIECE_INFO[details.piece] || PIECE_INFO.p;
  const checkSuffix = details.isMate
    ? 'e dá xeque-mate'
    : details.isCheck
      ? 'e dá xeque'
      : '';

  let pt = '';
  if (details.isKingsideCastle || details.isQueensideCastle) {
    const base = details.isQueensideCastle ? 'Roque longo' : 'Roque curto';
    pt = checkSuffix ? `${base} ${checkSuffix}` : base;
  } else if (details.piece === 'p') {
    const promoInfo = details.promotion ? (PIECE_INFO[details.promotion] || PIECE_INFO.q) : null;
    if (details.isEnPassant) {
      const subj = details.pawnCaptureFile ? `Peão da coluna ${details.pawnCaptureFile}` : 'Peão';
      pt = `${subj} captura en passant em ${move.to}`;
      if (checkSuffix) pt += ` ${checkSuffix}`;
    } else if (details.isCapture) {
      const subj = details.pawnCaptureFile ? `Peão da coluna ${details.pawnCaptureFile}` : 'Peão';
      if (promoInfo && checkSuffix) {
        pt = `${subj} captura em ${move.to}, promove para ${promoInfo.name} ${checkSuffix}`;
      } else if (promoInfo) {
        pt = `${subj} captura em ${move.to} e promove para ${promoInfo.name}`;
      } else if (checkSuffix) {
        pt = `${subj} captura em ${move.to} ${checkSuffix}`;
      } else {
        pt = `${subj} captura em ${move.to}`;
      }
    } else {
      if (promoInfo && checkSuffix) {
        pt = `Peão para ${move.to}, promove para ${promoInfo.name} ${checkSuffix}`;
      } else if (promoInfo) {
        pt = `Peão para ${move.to} e promove para ${promoInfo.name}`;
      } else if (checkSuffix) {
        pt = `Peão para ${move.to} ${checkSuffix}`;
      } else {
        pt = `Peão para ${move.to}`;
      }
    }
  } else {
    const disText = formatDisambiguationText(details.disambiguation);
    const subject = disText ? `${pieceInfo.name} ${disText}` : pieceInfo.name;
    const action = details.isCapture
      ? `${subject} captura em ${move.to}`
      : `${subject} para ${move.to}`;
    pt = checkSuffix ? `${action} ${checkSuffix}` : action;
  }

  const origin = buildOriginHint(move, details, { ply: opts.ply });
  const breakdown = explainMoveTokens(move, { moveNumber, ply: opts.ply });
  const beginnerText = `${pt} (${numberedSan})`;

  const symbolHints = [];
  if (!details.isCastle && details.piece !== 'p') {
    symbolHints.push(`${pieceInfo.san} = ${pieceInfo.name}`);
  } else if (!details.isCastle && details.piece === 'p') {
    symbolHints.push('sem letra = Peão');
  }
  if (details.disambiguation) {
    symbolHints.push(`${details.disambiguation} = ${formatDisambiguationText(details.disambiguation)}`);
  }
  if (details.isCapture) {
    symbolHints.push(details.isEnPassant ? 'x = captura en passant' : 'x = captura');
  }
  if (details.promotion) {
    const promoInfo = PIECE_INFO[details.promotion] || PIECE_INFO.q;
    symbolHints.push(`=${promoInfo.san} = promove para ${promoInfo.name}`);
  }
  if (details.isCheck) symbolHints.push('+ = xeque');
  if (details.isMate) symbolHints.push('# = xeque-mate');
  if (details.isKingsideCastle) symbolHints.push('O-O = roque curto');
  if (details.isQueensideCastle) symbolHints.push('O-O-O = roque longo');

  const originBit = origin.short ? ` · Origem: ${origin.short}` : '';
  const symbolBit = symbolHints.length ? ` · ${symbolHints.join(', ')}` : '';
  const tooltip = `Lance ${moveNumber} (${colorLabel}): ${pt}${originBit}${symbolBit}`;
  const ariaLabel = `Lance ${moveNumber} das ${colorLabel}: ${pt}. Notação ${details.san}.${origin.short ? ` Origem ${origin.short}.` : ''}`;

  return {
    san: details.san,
    numberedSan,
    moveNumber,
    color,
    colorLabel,
    pt,
    beginnerText,
    originShort: origin.short,
    originSentence: origin.sentence,
    tooltip,
    ariaLabel,
    tokens: breakdown.parts,
    details
  };
}

export function formatMoveText(move, mode = 'beginner', opts = {}) {
  const m = normalizeNotationMode(mode);
  const info = describeMove(move, opts);
  if (!info.san) return '';
  if (m === 'beginner') {
    const prefix = opts.includeColor ? `${info.colorLabel}: ` : '';
    const origin = opts.withOrigin && info.originShort ? ` [${info.originShort}]` : '';
    return `${prefix}${info.beginnerText}${origin}`;
  }
  if (m === 'intermediate') {
    const prefix = opts.includeColor ? `${info.colorLabel}: ` : '';
    return `${prefix}${info.numberedSan}`;
  }
  const sanText = opts.compactBlack && info.color === 'b' ? info.san : info.numberedSan;
  return opts.includeColor ? `${info.colorLabel}: ${sanText}` : sanText;
}

export function formatMoveHtml(move, mode = 'beginner', opts = {}) {
  const m = normalizeNotationMode(mode);
  const info = describeMove(move, opts);
  if (!info.san) return '';

  const interactive = opts.interactive !== false;
  const tabAttr = interactive && m !== 'advanced' ? ' tabindex="0"' : '';
  const tipAttr = m !== 'advanced'
    ? ` data-notation-tip="${escHtml(info.tooltip)}" title="${escHtml(info.tooltip)}" aria-label="${escHtml(info.ariaLabel)}"`
    : '';
  const extraClass = opts.className ? ` ${escHtml(opts.className)}` : '';
  const colorPrefix = opts.includeColor
    ? `<span class="not-color-tag not-color-${info.color}">${escHtml(info.colorLabel)}:</span> `
    : '';

  if (m === 'beginner') {
    const originHtml = opts.withOrigin && info.originShort
      ? ` <span class="not-origin">(${escHtml(info.originShort)})</span>`
      : '';
    return `<span class="not-move not-beginner${extraClass}"${tabAttr}${tipAttr}>${colorPrefix}<span class="not-pt">${escHtml(info.pt)}</span> <code class="not-san">(${escHtml(info.numberedSan)})</code>${originHtml}</span>`;
  }

  if (m === 'intermediate') {
    return `<span class="not-move not-intermediate${extraClass}"${tabAttr}${tipAttr}>${colorPrefix}<code class="not-san">${escHtml(info.numberedSan)}</code></span>`;
  }

  const sanOut = opts.compactBlack && info.color === 'b' ? info.san : info.numberedSan;
  return `<span class="not-move not-advanced${extraClass}">${colorPrefix}<code class="not-san">${escHtml(sanOut)}</code></span>`;
}

export function parseUciLine(uciMoves, startFen = undefined) {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const list = [];
  for (const uci of uciMoves || []) {
    const mv = chess.move(uciToMoveObj(uci));
    if (!mv) break;
    list.push(mv);
  }
  return list;
}

export function formatLineText(moves, mode = 'beginner', opts = {}) {
  const m = normalizeNotationMode(mode);
  if (!Array.isArray(moves) || !moves.length) return '';
  const maxMoves = opts.maxMoves && opts.maxMoves > 0 ? opts.maxMoves : moves.length;
  const slice = moves.slice(0, maxMoves);
  const remaining = moves.length - slice.length;

  if (m === 'beginner') {
    const joined = slice.map((mv, idx) => formatMoveText(mv, 'beginner', { ply: idx })).join(' · ');
    return remaining > 0 ? `${joined} · +${remaining} ${remaining === 1 ? 'lance' : 'lances'}` : joined;
  }

  if (m === 'intermediate') {
    const joined = slice.map((mv, idx) => formatMoveText(mv, 'intermediate', { ply: idx })).join('  ');
    return remaining > 0 ? `${joined} … (+${remaining})` : joined;
  }

  const joined = slice.map((mv, idx) => formatMoveText(mv, 'advanced', {
    ply: idx,
    compactBlack: idx > 0 && getMoveColor(mv, idx) === 'b' && getMoveColor(slice[idx - 1], idx - 1) === 'w'
  })).join(' ');
  return remaining > 0 ? `${joined} …` : joined;
}

export function formatLineHtml(moves, mode = 'beginner', opts = {}) {
  const m = normalizeNotationMode(mode);
  if (!Array.isArray(moves) || !moves.length) return '';
  const maxMoves = opts.maxMoves && opts.maxMoves > 0 ? opts.maxMoves : moves.length;
  const slice = moves.slice(0, maxMoves);
  const remaining = moves.length - slice.length;
  const interactive = opts.interactive !== false;

  if (m === 'beginner') {
    const items = slice.map((mv, idx) => formatMoveHtml(mv, 'beginner', {
      ply: idx,
      interactive,
      className: opts.tokenClass
    }));
    const suffix = remaining > 0
      ? ` <span class="not-more">+${remaining} ${remaining === 1 ? 'lance' : 'lances'}</span>`
      : '';
    return items.join('<span class="not-sep" aria-hidden="true"> · </span>') + suffix;
  }

  if (m === 'intermediate') {
    const items = slice.map((mv, idx) => formatMoveHtml(mv, 'intermediate', {
      ply: idx,
      interactive,
      className: opts.tokenClass
    }));
    const suffix = remaining > 0 ? ` <span class="not-more">… (+${remaining})</span>` : '';
    return items.join(' ') + suffix;
  }

  const items = slice.map((mv, idx) => formatMoveHtml(mv, 'advanced', {
    ply: idx,
    interactive: false,
    compactBlack: idx > 0 && getMoveColor(mv, idx) === 'b' && getMoveColor(slice[idx - 1], idx - 1) === 'w',
    className: opts.tokenClass
  }));
  const suffix = remaining > 0 ? ` <span class="not-more">…</span>` : '';
  return items.join(' ') + suffix;
}

export function buildLineTooltip(moves, maxMoves = 6) {
  if (!Array.isArray(moves) || !moves.length) return '';
  const slice = moves.slice(0, maxMoves);
  const summary = slice.map((mv, idx) => {
    const info = describeMove(mv, { ply: idx });
    return `${info.numberedSan} = ${info.pt}${info.originShort ? ` (${info.originShort})` : ''}`;
  }).join(' | ');
  return moves.length > maxMoves ? `${summary} | …` : summary;
}

export function renderNotationGuideHtml(sampleMove = null) {
  const piecesHtml = NOTATION_GUIDE.pieces
    .map(p => `<span class="not-guide-chip"><code>${escHtml(p.symbol)}</code> <b>${escHtml(p.name)}</b> <small>${escHtml(p.hint)}</small></span>`)
    .join('');

  const symbolsHtml = NOTATION_GUIDE.symbols
    .map(s => `<span class="not-guide-chip"><code>${escHtml(s.symbol)}</code> <span>${escHtml(s.meaning)}</span></span>`)
    .join('');

  let liveExampleHtml = '';
  if (sampleMove) {
    const info = describeMove(sampleMove);
    const partsHtml = info.tokens
      .map(t => `<span class="not-decode-part"><code>${escHtml(t.token)}</code> ${escHtml(t.meaning)}</span>`)
      .join('');
    liveExampleHtml = `
      <div class="not-guide-live">
        <strong>Último lance decodificado:</strong>
        <span class="not-guide-live-main">${escHtml(info.beginnerText)}</span>
        ${info.originSentence ? `<span class="not-guide-origin">${escHtml(info.originSentence)}</span>` : ''}
        <div class="not-decode-list">${partsHtml}</div>
      </div>
    `;
  } else {
    liveExampleHtml = `
      <div class="not-guide-live">
        <strong>Exemplo prático:</strong>
        <span class="not-guide-live-main">Cavalo captura em d4 e dá xeque (3... Nxd4+)</span>
        <span class="not-guide-origin">3... = lance 3 das Pretas · N = Cavalo · x = captura · d4 = casa destino · + = xeque.</span>
      </div>
    `;
  }

  return `
    <div class="not-guide-head">
      <strong>Guia rápido de notação (SAN internacional → português)</strong>
      <small>Números indicam o lance e a cor; siglas em inglês identificam a peça.</small>
    </div>
    <div class="not-guide-row">
      <span class="not-guide-label">Peças:</span>
      <div class="not-guide-chips">${piecesHtml}</div>
    </div>
    <div class="not-guide-row">
      <span class="not-guide-label">Números e sinais:</span>
      <div class="not-guide-chips">${symbolsHtml}</div>
    </div>
    ${liveExampleHtml}
  `;
}
