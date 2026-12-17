import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { best } from './engine.mjs';
import { portrait } from './portraits.mjs';
import {
  NOTATION_MODE_META,
  normalizeNotationMode,
  describeMove,
  formatMoveText,
  formatMoveHtml,
  parseUciLine,
  formatLineText,
  formatLineHtml,
  buildLineTooltip,
  renderNotationGuideHtml
} from './notation.mjs';
import book from './openings.json' with { type: 'json' };
import mentorData from './mentor-data.json' with { type: 'json' };
import { mountContinuation } from './continuation.mjs';

const TEACHER_PORTRAIT_IDS = {
  clara: 53,
  rafael: 54,
  helena: 55,
  caio: 56
};

const PROGRESS_KEY = 'mentorProgress';
const PREFS_KEY = 'mentorPrefs';

const PIECE_META = {
  p: { name: 'peão', art: 'o', indef: 'um', val: 1 },
  n: { name: 'cavalo', art: 'o', indef: 'um', val: 3 },
  b: { name: 'bispo', art: 'o', indef: 'um', val: 3 },
  r: { name: 'torre', art: 'a', indef: 'uma', val: 5 },
  q: { name: 'dama', art: 'a', indef: 'uma', val: 9 },
  k: { name: 'rei', art: 'o', indef: 'um', val: 100 }
};

const STOP_WORDS = new Set([
  'quero', 'aprender', 'treinar', 'estudar', 'ensina', 'ensine', 'ensinar', 'me', 'como',
  'jogar', 'jogo', 'uma', 'um', 'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos',
  'com', 'para', 'pra', 'no', 'na', 'nos', 'nas', 'sobre', 'linha', 'variante', 'xadrez',
  'por', 'favor', 'qual', 'quais', 'melhor', 'boa', 'bom', 'gostaria', 'mostrar', 'mostre',
  'brancas', 'pretas', 'negras', 'jogando', 'contra', 'responder', 'e', 'ou', 'em', 'que'
]);

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5', 'c6', 'd6', 'e6', 'f6']);

let catalogPromise = null;
let engineBusy = false;
const evalCache = new Map();
let activeCleanup = null;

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

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function readMentorProgress() {
  const data = readJson(PROGRESS_KEY, {});
  return data && typeof data === 'object' ? data : {};
}

function progressKey(lineId, color) {
  return `${lineId}::${color}`;
}

function saveLineProgress(entry, color, update) {
  const all = readMentorProgress();
  const key = progressKey(entry.id, color);
  const prev = all[key] || {
    name: entry.title,
    eco: entry.eco,
    color,
    bestStep: 0,
    totalSteps: update.totalSteps || 1,
    completed: false,
    clean: false,
    attempts: 0,
    lastTeacher: update.teacherId || 'clara',
    updatedAt: Date.now()
  };

  const next = {
    ...prev,
    name: entry.title,
    eco: entry.eco,
    color,
    totalSteps: Math.max(1, update.totalSteps ?? prev.totalSteps),
    bestStep: Math.max(prev.bestStep || 0, update.step ?? 0),
    completed: Boolean(prev.completed || update.completed),
    clean: Boolean(prev.clean || (update.completed && update.clean)),
    attempts: (prev.attempts || 0) + (update.bumpAttempt ? 1 : 0),
    lastTeacher: update.teacherId || prev.lastTeacher,
    updatedAt: Date.now()
  };
  all[key] = next;
  writeJson(PROGRESS_KEY, all);
  return next;
}

function readPrefs() {
  const prefs = readJson(PREFS_KEY, {});
  return {
    teacherId: prefs.teacherId || mentorData.teachers[0].id,
    color: prefs.color === 'b' ? 'b' : 'w',
    notationMode: normalizeNotationMode(prefs.notationMode)
  };
}

function savePrefs(patch) {
  const current = readPrefs();
  writeJson(PREFS_KEY, { ...current, ...patch });
}

function uciToMoveObj(uci) {
  if (!uci || uci.length < 4) return null;
  const obj = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length >= 5) obj.promotion = uci[4];
  return obj;
}

function countPlayerMoves(moves, color) {
  let count = 0;
  for (let i = 0; i < moves.length; i++) {
    if ((i % 2 === 0 ? 'w' : 'b') === color) count++;
  }
  return count;
}

function getEntryMoves(entry) {
  if (entry._verboseMoves) return entry._verboseMoves;
  entry._verboseMoves = parseUciLine(entry.moves);
  return entry._verboseMoves;
}

function formatLineSan(entry) {
  if (entry._sanPreview) return entry._sanPreview;
  entry._sanPreview = formatLineText(getEntryMoves(entry), 'advanced');
  return entry._sanPreview;
}

function formatEntryMovesHtml(entry, notationMode) {
  const moves = getEntryMoves(entry);
  if (notationMode === 'beginner') {
    return formatLineHtml(moves, 'beginner', { maxMoves: 4, interactive: false });
  }
  if (notationMode === 'intermediate') {
    return formatLineHtml(moves, 'intermediate', { maxMoves: 8, interactive: false });
  }
  return formatLineHtml(moves, 'advanced', { interactive: false });
}

function getFamilyGuide(title) {
  const normTitle = normalize(title);
  for (const [family, text] of Object.entries(mentorData.familyGuides)) {
    if (normTitle.includes(normalize(family))) return text;
  }
  return 'Observe a coordenação das peças: controle o centro, desenvolva cavalos e bispos e proteja o rei com o roque.';
}

function buildCatalog(rawLines) {
  return rawLines.map((item, idx) => {
    const title = String(item[0] || '');
    const moves = Array.isArray(item[1]) ? item[1] : [];
    const parts = title.split(' · ');
    const eco = /^[A-E]\d{2}$/.test(parts[0]) ? parts[0] : (title.match(/\b([A-E]\d{2})\b/)?.[1] || '');
    const family = parts[1] || parts[0] || title;
    const variant = parts.slice(2).join(' · ') || 'Linha principal';
    const plyCount = moves.length;
    const difficulty = plyCount <= 6 ? 'essencial' : plyCount <= 12 ? 'intermediaria' : 'profunda';
    const normTitle = normalize(title);

    let popularScore = 0;
    if (plyCount >= 4 && plyCount <= 10) popularScore += 28;
    else if (plyCount <= 14) popularScore += 14;
    if (/\b(main line|classica|giuoco piano|giuoco pianissimo|sistema londres|normal|fechada|aberta|avanco|trocas|najdorf|dragon|alapin|berlin|morphy|dois cavalos)\b/.test(normTitle)) {
      popularScore += 24;
    }
    if (parts.length <= 2) popularScore += 18;
    if (/gambit|trap|attack/.test(normTitle)) popularScore += 4;
    if (/grob|amar|barnes|kadas|sodium|ware|clemenz|mieses|crab|potato|walrus/.test(normTitle)) {
      popularScore -= 30;
    }

    return {
      id: `${eco}|${title}|${moves.join(',')}`,
      index: idx,
      eco,
      title,
      family,
      variant,
      moves,
      plyCount,
      difficulty,
      popularScore,
      searchText: `${normTitle} ${normalize(eco)} ${moves.slice(0, 6).join(' ')}`,
      _sanPreview: null,
      _verboseMoves: null
    };
  });
}

async function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = import('./lines.json', { with: { type: 'json' } })
      .then(mod => buildCatalog(mod.default));
  }
  return catalogPromise;
}

export function parseNaturalQuery(rawQuery) {
  const raw = String(rawQuery || '').trim();
  const norm = normalize(raw);

  let detectedColor = null;
  if (/\b(de pretas|com pretas|com as pretas|para pretas|jogando de pretas|pretas|negras|contra 1\.?\s*e4|contra e4|contra 1\.?\s*d4|contra d4|responder a? 1\.?\s*e4|responder a? e4|responder a? 1\.?\s*d4|responder a? d4)\b/.test(norm)) {
    detectedColor = 'b';
  } else if (/\b(de brancas|com brancas|com as brancas|para brancas|jogando de brancas|brancas)\b/.test(norm)) {
    detectedColor = 'w';
  }

  const preferBeginner = /\b(iniciante|iniciantes|basico|basica|simples|facil|comecar|primeiros passos)\b/.test(norm);
  const ecos = [...new Set((norm.match(/\b[a-e][0-9]{2}\b/g) || []).map(e => e.toUpperCase()))];

  // Detect move sequence fragments like "1. e4 c5" or "d4 d5"
  const moveTokens = [];
  const movePattern = /\b(?:[1-9]\.)?\s*([a-h][1-8]|[ncbrqk][a-h]?[1-8]?x?[a-h][1-8])\b/g;
  const cleanedForMoves = norm.replace(/\b[a-e][0-9]{2}\b/g, ' ');
  for (const m of cleanedForMoves.matchAll(movePattern)) {
    const tok = m[1];
    if (/^[a-h][1-8]$/.test(tok) || /^[ncbrq][a-h][1-8]$/.test(tok)) {
      moveTokens.push(tok);
    }
  }

  const matchedAliases = [];
  for (const alias of mentorData.aliases) {
    for (const trig of alias.triggers) {
      const nTrig = normalize(trig);
      if (nTrig && norm.includes(nTrig)) {
        matchedAliases.push(alias);
        break;
      }
    }
  }

  if (!detectedColor && matchedAliases.length === 1 && /\b(defesa|contra|responder)\b/.test(norm)) {
    detectedColor = matchedAliases[0].defaultColor || null;
  }

  const words = norm
    .replace(/[^\p{L}0-9\s-]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP_WORDS.has(w) && !/^[a-e][0-9]{2}$/.test(w));

  return {
    raw,
    norm,
    detectedColor,
    preferBeginner,
    ecos,
    moveTokens,
    matchedAliases,
    words
  };
}

function searchCatalog(catalog, rawQuery, { teacher, color, statusFilter, progressMap }) {
  const parsed = parseNaturalQuery(rawQuery);
  const hasQuery = Boolean(parsed.raw);
  const scored = [];

  const aliasTerms = parsed.matchedAliases.flatMap(a => a.terms.map(normalize));
  const aliasEcos = new Set(parsed.matchedAliases.flatMap(a => a.ecos || []));

  for (const entry of catalog) {
    const prog = progressMap[progressKey(entry.id, color)];
    if (statusFilter === 'in_progress' && (!prog || prog.completed || prog.bestStep <= 0)) continue;
    if (statusFilter === 'completed' && (!prog || !prog.completed)) continue;
    if (statusFilter === 'beginner' && entry.plyCount > 10) continue;

    let score = entry.popularScore;
    let matched = !hasQuery;

    if (!hasQuery) {
      if (teacher?.focusEcos?.includes(entry.eco)) score += 65;
      if (statusFilter === 'recommended') {
        if (!teacher?.focusEcos?.includes(entry.eco) && entry.popularScore < 30) continue;
      }
    } else {
      if (parsed.ecos.length) {
        if (parsed.ecos.includes(entry.eco)) {
          score += 140;
          matched = true;
        }
      }

      if (aliasTerms.length) {
        let aliasHit = false;
        for (const term of aliasTerms) {
          if (entry.searchText.includes(term)) {
            score += 95;
            aliasHit = true;
          }
        }
        if (aliasEcos.has(entry.eco)) {
          score += 48;
          aliasHit = true;
        }
        if (aliasHit) matched = true;
      }

      if (parsed.words.length) {
        let wordHits = 0;
        for (const w of parsed.words) {
          if (entry.searchText.includes(w)) wordHits++;
        }
        if (wordHits === parsed.words.length) {
          score += 90 + wordHits * 12;
          matched = true;
        } else if (wordHits > 0 && !aliasTerms.length && !parsed.ecos.length) {
          score += wordHits * 35;
          matched = true;
        } else if (wordHits > 0) {
          score += wordHits * 25;
        }
      }

      if (parsed.moveTokens.length) {
        const dests = entry.moves.slice(0, 8).map(u => u.slice(2, 4));
        const allFound = parsed.moveTokens.every(tok => {
          const sq = tok.slice(-2);
          return dests.includes(sq);
        });
        if (allFound) {
          score += 65;
          matched = true;
        }
      }

      if (!matched && parsed.norm.length >= 2 && entry.searchText.includes(parsed.norm)) {
        score += 75;
        matched = true;
      }
    }

    if (!matched) continue;

    if (parsed.preferBeginner) {
      if (entry.plyCount <= 8) score += 35;
      else if (entry.plyCount > 14) score -= 25;
    }
    if (prog?.completed) score += 4;
    if (prog && !prog.completed && prog.bestStep > 0) score += 8;

    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.plyCount - b.entry.plyCount || a.entry.index - b.entry.index);
  return { parsed, results: scored.map(s => s.entry) };
}

export function teacherAvatarSvg(teacher) {
  const id = TEACHER_PORTRAIT_IDS[teacher?.id] ?? 53;
  const html = String(portrait(id) || '');
  return html.includes('roque-portrait')
    ? html
    : `<span class="roque-portrait" aria-hidden="true">${html}</span>`;
}

function pieceLabel(type, withIndef = false) {
  const info = PIECE_META[type] || PIECE_META.p;
  return `${withIndef ? info.indef : info.art} ${info.name}`;
}

function controlledCenterSquares(fenAfter, square) {
  try {
    const pos = new Chess(fenAfter);
    const piece = pos.get(square);
    if (!piece) return [];
    // Compute squares attacked from `square` cleanly by flipping side if needed is not safe when king in check;
    // instead compute geometric control for minor pieces/pawns in opening.
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]);
    const hits = [];
    const add = (f, r) => {
      if (f < 0 || f > 7 || r < 1 || r > 8) return;
      const sq = String.fromCharCode(97 + f) + r;
      if (CENTER_SQUARES.has(sq)) hits.push(sq);
    };
    if (piece.type === 'p') {
      const dir = piece.color === 'w' ? 1 : -1;
      add(file - 1, rank + dir);
      add(file + 1, rank + dir);
    } else if (piece.type === 'n') {
      for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
        add(file + df, rank + dr);
      }
    } else if (piece.type === 'b' || piece.type === 'q') {
      for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        for (let step = 1; step <= 6; step++) {
          const nf = file + df * step, nr = rank + dr * step;
          if (nf < 0 || nf > 7 || nr < 1 || nr > 8) break;
          const sq = String.fromCharCode(97 + nf) + nr;
          if (CENTER_SQUARES.has(sq)) hits.push(sq);
          if (pos.get(sq)) break;
        }
      }
    }
    return hits;
  } catch {
    return [];
  }
}

function explainMovePurpose(fenBefore, moveObj, hideSquares = false) {
  if (!moveObj) return 'Segue o plano principal da variante.';
  const after = new Chess(moveObj.after);
  const actor = pieceLabel(moveObj.piece);
  const fromRank = Number(moveObj.from[1]);
  const homeRank = moveObj.color === 'w' ? 1 : 8;

  if (after.isCheckmate()) return `Aplica xeque-mate com ${actor}!`;
  if (moveObj.san === 'O-O' || moveObj.san === 'O-O-O') {
    return 'Faz o roque para colocar o rei em segurança e ativar a torre.';
  }
  if (moveObj.captured) {
    const cap = pieceLabel(moveObj.captured, true);
    if (after.inCheck()) return `Captura ${cap} com xeque, ganhando tempo sobre o rei adversário.`;
    return `Captura ${cap}${hideSquares ? '' : ` em ${moveObj.to}`}, mantendo o equilíbrio e abrindo linhas.`;
  }
  if (after.inCheck()) {
    return `Usa ${actor} para dar xeque e restringir as opções do adversário.`;
  }

  // Check if the move defends a piece/pawn that was attacked before
  const before = new Chess(fenBefore);
  const centerHits = controlledCenterSquares(moveObj.after, moveObj.to);

  if (moveObj.piece === 'p') {
    if (CENTER_SQUARES.has(moveObj.to)) {
      if (hideSquares) return 'Ocupa o centro com um peão e abre diagonais para o bispo e a dama.';
      return `Ocupa o centro em ${moveObj.to}${centerHits.length ? `, controlando ${centerHits.join(' e ')}` : ''} e libera linhas para as peças.`;
    }
    if (moveObj.to === 'c4' || moveObj.to === 'c5') {
      return hideSquares
        ? 'Disputa o centro pela lateral para pressionar a estrutura adversária.'
        : `Pressiona o centro pela lateral em ${moveObj.to}${centerHits.length ? `, disputando ${centerHits.join(' e ')}` : ''}.`;
    }
    if (['g3', 'b3', 'g6', 'b6'].includes(moveObj.to)) {
      return 'Prepara o fianchetto para ativar o bispo na grande diagonal.';
    }
    if (['c3', 'd3', 'e3', 'c6', 'd6', 'e6'].includes(moveObj.to)) {
      return hideSquares
        ? 'Reforça o centro e prepara o apoio para o desenvolvimento das peças.'
        : `Reforça o centro e apoia a estrutura de peões em ${moveObj.to}.`;
    }
    if (['a6', 'h6', 'a3', 'h3'].includes(moveObj.to)) {
      return hideSquares
        ? 'Lance profilático de peão lateral para controlar invasões ou preparar expansão.'
        : `Controla casas importantes na ala em ${moveObj.to} e evita saltos ou cravadas incômodas.`;
    }
    return hideSquares
      ? 'Avança o peão para ganhar espaço e apoiar o plano da abertura.'
      : `Avança o peão para ${moveObj.to}, ganhando espaço no plano da variante.`;
  }

  if ((moveObj.piece === 'n' || moveObj.piece === 'b') && fromRank === homeRank) {
    if (moveObj.piece === 'b' && (moveObj.to === 'c4' || moveObj.to === 'c5')) {
      return hideSquares
        ? 'Desenvolve o bispo para uma diagonal ativa mirando a casa sensível perto do rei.'
        : `Desenvolve o bispo para ${moveObj.to}, mirando a casa sensível ${moveObj.color === 'w' ? 'f7' : 'f2'} e preparando o roque.`;
    }
    if (moveObj.piece === 'b' && (moveObj.to === 'b5' || moveObj.to === 'b4')) {
      return hideSquares
        ? 'Desenvolve o bispo com pressão direta sobre o cavalo da ala da dama.'
        : `Desenvolve o bispo para ${moveObj.to}, pressionando o cavalo adversário e disputando o controle central.`;
    }
    if (moveObj.piece === 'b' && (moveObj.to === 'f4' || moveObj.to === 'f5')) {
      return hideSquares
        ? 'Desenvolve o bispo para fora da cadeia de peões antes de fechar o centro.'
        : `Desenvolve o bispo para ${moveObj.to}, mantendo-o ativo fora da cadeia de peões.`;
    }
    if (centerHits.length && !hideSquares) {
      return `Desenvolve ${actor} para ${moveObj.to}, controlando ${centerHits.join(' e ')} e aproximando o roque.`;
    }
    return hideSquares
      ? `Desenvolve ${actor} da primeira fileira para melhorar o controle central.`
      : `Desenvolve ${actor} para ${moveObj.to}, aumentando sua atividade no centro.`;
  }

  if (moveObj.piece === 'q') {
    return hideSquares
      ? 'Ativa a dama em coordenação com as outras peças, conectando torres ou criando pressão.'
      : `Posiciona a dama em ${moveObj.to} para coordenar o ataque e conectar as torres.`;
  }
  if (moveObj.piece === 'r') {
    return hideSquares
      ? 'Centraliza a torre em uma coluna importante para apoiar o centro.'
      : `Ativa a torre em ${moveObj.to}, apoiando o centro e preparando futuras rupturas.`;
  }

  // Fallback checking if opponent had attacked squares
  if (before.inCheck()) return `Resolve o xeque com ${actor} mantendo a posição organizada.`;
  return hideSquares
    ? `Melhora a coordenação de ${actor} dentro do plano desta variante.`
    : `Melhora a posição de ${actor} em ${moveObj.to} seguindo o plano da variante.`;
}

function findImmediateThreats(fenAfter) {
  const pos = new Chess(fenAfter);
  const oppMoves = pos.moves({ verbose: true });

  // 1. Immediate checkmate
  const mateReply = oppMoves.find(m => m.san.endsWith('#'));
  if (mateReply) {
    return {
      kind: 'mate',
      severity: 'blunder',
      netLoss: 100,
      reply: mateReply,
      summary: `Permite xeque-mate imediato com ${mateReply.san} (${mateReply.from} → ${mateReply.to}).`
    };
  }

  // 2. Hanging pieces & winning material captures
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
        worst = { reply: r, netLoss, hanging, victim: r.captured };
      }
    }
  }

  if (worst) {
    return {
      kind: worst.hanging ? 'hanging' : 'material',
      severity: worst.netLoss >= 2 ? 'blunder' : 'imprecision',
      netLoss: worst.netLoss,
      hanging: worst.hanging,
      victim: worst.victim,
      reply: worst.reply
    };
  }

  // 3. Disruptive safe check
  for (const r of oppMoves) {
    if (!r.san.endsWith('+')) continue;
    const afterR = new Chess(r.after);
    const replies = afterR.moves({ verbose: true });
    const capturedSafely = replies.some(x => x.to === r.to && (PIECE_META[x.piece]?.val || 1) <= (PIECE_META[r.piece]?.val || 1));
    if (!capturedSafely && replies.length <= 4) {
      return {
        kind: 'check',
        severity: 'imprecision',
        netLoss: 0,
        reply: r,
        summary: `Permite o xeque incômodo ${r.san}, limitando suas respostas e custando iniciativa.`
      };
    }
  }

  return null;
}

export function analyzeDeviationOffline(fenBefore, playedMove, expectedMove, openingsBook = book, ply = 0, notationMode = 'beginner') {
  const mode = normalizeNotationMode(notationMode);
  const afterKey = playedMove.after.split(' ').slice(0, 4).join(' ');
  const otherOpening = openingsBook[afterKey] || null;
  const threat = findImmediateThreats(playedMove.after);

  // Check if threat existed BEFORE playedMove (missed defense) vs newly created
  const priorThreat = findImmediateThreats(fenBefore);
  const expectedPurpose = explainMovePurpose(fenBefore, expectedMove, false);

  const fmtPlayedText = formatMoveText(playedMove, mode, { ply });
  const fmtPlayedHtml = formatMoveHtml(playedMove, mode, { ply });
  const fmtExpectedText = formatMoveText(expectedMove, mode, { ply });
  const fmtExpectedHtml = formatMoveHtml(expectedMove, mode, { ply });
  const fmtThreatText = threat?.reply ? formatMoveText(threat.reply, mode, { ply: ply + 1 }) : '';
  const fmtThreatHtml = threat?.reply ? formatMoveHtml(threat.reply, mode, { ply: ply + 1 }) : '';
  const playedOrigin = `${playedMove.from} → ${playedMove.to}`;
  const expectedOrigin = `${expectedMove.from} → ${expectedMove.to}`;
  const threatOrigin = threat?.reply ? `${threat.reply.from} → ${threat.reply.to}` : '';

  const notes = [];
  let verdict = 'alternative'; // 'book' | 'alternative' | 'imprecision' | 'blunder'
  let headline = 'Alternativa fora desta linha';
  let primaryReason = '';
  let primaryReasonHtml = '';

  if (threat && threat.kind === 'mate') {
    verdict = 'blunder';
    headline = 'Perigo: xeque-mate permitido';
    primaryReason = `Permite xeque-mate imediato com ${fmtThreatText} (${threatOrigin}).`;
    primaryReasonHtml = `Permite xeque-mate imediato com ${fmtThreatHtml} (${esc(threatOrigin)}).`;
  } else if (threat && (threat.kind === 'hanging' || threat.kind === 'material')) {
    const movedIntoTrouble = threat.reply.to === playedMove.to;
    const victimLabel = pieceLabel(threat.victim);
    if (movedIntoTrouble && threat.hanging) {
      primaryReason = `Seu ${PIECE_META[playedMove.piece].name} em ${playedMove.to} ficou pendurado sem defesa: o adversário captura de graça com ${fmtThreatText} (${threatOrigin}).`;
      primaryReasonHtml = `Seu ${esc(PIECE_META[playedMove.piece].name)} em ${esc(playedMove.to)} ficou pendurado sem defesa: o adversário captura de graça com ${fmtThreatHtml} (${esc(threatOrigin)}).`;
    } else if (movedIntoTrouble) {
      primaryReason = `Em ${playedMove.to}, ${victimLabel} pode ser capturado por uma peça de menor valor com ${fmtThreatText} (${threatOrigin}), gerando perda de material.`;
      primaryReasonHtml = `Em ${esc(playedMove.to)}, ${esc(victimLabel)} pode ser capturado por uma peça de menor valor com ${fmtThreatHtml} (${esc(threatOrigin)}), gerando perda de material.`;
    } else if (threat.hanging) {
      primaryReason = `${fmtPlayedText} deixou ${victimLabel} em ${threat.reply.to} sem proteção — o adversário pode capturar com ${fmtThreatText} (${threatOrigin}).`;
      primaryReasonHtml = `${fmtPlayedHtml} deixou ${esc(victimLabel)} em ${esc(threat.reply.to)} sem proteção — o adversário pode capturar com ${fmtThreatHtml} (${esc(threatOrigin)}).`;
    } else {
      primaryReason = `${fmtPlayedText} permite ${fmtThreatText} (${threatOrigin}), ganhando material sobre ${victimLabel} em ${threat.reply.to}.`;
      primaryReasonHtml = `${fmtPlayedHtml} permite ${fmtThreatHtml} (${esc(threatOrigin)}), ganhando material sobre ${esc(victimLabel)} em ${esc(threat.reply.to)}.`;
    }
    verdict = threat.netLoss >= 2 ? 'blunder' : 'imprecision';
    headline = threat.hanging ? 'Atenção: peça pendurada' : 'Atenção: perda de material';
  } else if (otherOpening) {
    verdict = 'book';
    headline = 'Outra variante da teoria';
    primaryReason = `${fmtPlayedText} (${playedOrigin}) é um lance válido e entra em "${otherOpening}", mas foge da sequência que estamos praticando agora.`;
    primaryReasonHtml = `${fmtPlayedHtml} (${esc(playedOrigin)}) é um lance válido e entra em "${esc(otherOpening)}", mas foge da sequência que estamos praticando agora.`;
  } else {
    // Positional heuristics (never falsely call solid moves a blunder!)
    const posBefore = new Chess(fenBefore);
    const homeRank = playedMove.color === 'w' ? 1 : 8;
    const pawnRank = playedMove.color === 'w' ? '2' : '7';

    if (playedMove.piece === 'p' && ((playedMove.color === 'w' && ['f3', 'g4'].includes(playedMove.to)) || (playedMove.color === 'b' && ['f6', 'g5'].includes(playedMove.to))) && ply < 8) {
      verdict = 'imprecision';
      headline = 'Atenção à segurança do rei';
      primaryReason = `${fmtPlayedText} enfraquece a diagonal do seu rei muito cedo na abertura.`;
      primaryReasonHtml = `${fmtPlayedHtml} enfraquece a diagonal do seu rei muito cedo na abertura.`;
    } else if (playedMove.piece === 'q' && ply < 8 && !playedMove.captured) {
      verdict = 'imprecision';
      headline = 'Dama exposta cedo demais';
      primaryReason = `${fmtPlayedText}: sair com a dama em ${playedMove.to} tão cedo pode dar tempos ao adversário atacando-a enquanto desenvolve as próprias peças.`;
      primaryReasonHtml = `${fmtPlayedHtml}: sair com a dama em ${esc(playedMove.to)} tão cedo pode dar tempos ao adversário atacando-a enquanto desenvolve as próprias peças.`;
    } else if (playedMove.piece === 'n' && ['a3', 'h3', 'a6', 'h6'].includes(playedMove.to)) {
      verdict = 'imprecision';
      headline = 'Cavalo na borda do tabuleiro';
      primaryReason = `${fmtPlayedText}: o cavalo em ${playedMove.to} controla menos casas centrais do que em casas naturais como c3/f3 ou c6/f6.`;
      primaryReasonHtml = `${fmtPlayedHtml}: o cavalo em ${esc(playedMove.to)} controla menos casas centrais do que em casas naturais como c3/f3 ou c6/f6.`;
    } else if ((playedMove.piece === 'b' || playedMove.piece === 'n') && ['d3', 'e3', 'd6', 'e6'].includes(playedMove.to)) {
      const blockedFile = playedMove.to[0];
      const blockedPawn = posBefore.get(blockedFile + pawnRank);
      if (blockedPawn && blockedPawn.type === 'p' && blockedPawn.color === playedMove.color) {
        notes.push(`Esse posicionamento em ${playedMove.to} pode travar o avanço do peão de ${blockedFile}${pawnRank}.`);
      }
      primaryReason = `${fmtPlayedText} é uma alternativa possível, mas diverge do plano desta linha.`;
      primaryReasonHtml = `${fmtPlayedHtml} é uma alternativa possível, mas diverge do plano desta linha.`;
    } else if (playedMove.piece === 'p' && ['a', 'h'].includes(playedMove.to[0]) && ply < 6 && !EXTENDED_CENTER.has(playedMove.to)) {
      verdict = 'imprecision';
      headline = 'Lance lento na abertura';
      primaryReason = `Mover peões da borda com ${fmtPlayedText} tão cedo atrasa o desenvolvimento das peças centrais e o roque.`;
      primaryReasonHtml = `Mover peões da borda com ${fmtPlayedHtml} tão cedo atrasa o desenvolvimento das peças centrais e o roque.`;
    } else if (threat && threat.kind === 'check') {
      verdict = 'imprecision';
      headline = 'Permite xeque incômodo';
      primaryReason = `Permite o xeque incômodo ${fmtThreatText} (${threatOrigin}), limitando suas respostas e custando iniciativa.`;
      primaryReasonHtml = `Permite o xeque incômodo ${fmtThreatHtml} (${esc(threatOrigin)}), limitando suas respostas e custando iniciativa.`;
    } else {
      verdict = 'alternative';
      headline = 'Alternativa jogável fora desta linha';
      primaryReason = `${fmtPlayedText} não perde peça de imediato e pode ser jogável em outra abordagem, mas não segue o plano desta variante.`;
      primaryReasonHtml = `${fmtPlayedHtml} não perde peça de imediato e pode ser jogável em outra abordagem, mas não segue o plano desta variante.`;
    }

    if (priorThreat && priorThreat.reply && priorThreat.reply.to !== playedMove.to && !threat) {
      notes.push('Você neutralizou a ameaça anterior, mas há uma opção mais fiel ao plano da variante.');
    }
    if (Number(playedMove.from[1]) !== homeRank && (playedMove.piece === 'n' || playedMove.piece === 'b') && ply < 8 && !playedMove.captured) {
      notes.push('Mover a mesma peça menor novamente no início pode atrasar o restante do desenvolvimento.');
    }
  }

  return {
    verdict,
    headline,
    primaryReason,
    primaryReasonHtml,
    expectedReason: `Nesta variante, a linha segue com ${fmtExpectedText} (${expectedOrigin}): ${expectedPurpose}`,
    expectedReasonHtml: `Nesta variante, a linha segue com ${fmtExpectedHtml} (${esc(expectedOrigin)}): ${esc(expectedPurpose)}`,
    notes,
    otherOpening,
    threatReply: threat?.reply || null
  };
}

function isEngineSafeForMentor() {
  if (engineBusy) return false;
  const mainStatus = document.getElementById('status')?.textContent || '';
  if (mainStatus.includes('pensando')) return false;
  if (document.getElementById('reviewGrid')) return false;
  return true;
}

async function evalPositionFast(fen) {
  if (evalCache.has(fen)) return evalCache.get(fen);
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    const val = chess.isCheckmate()
      ? { cp: chess.turn() === 'w' ? -10000 : 10000, move: '' }
      : { cp: 0, move: '' };
    evalCache.set(fen, val);
    return val;
  }
  const res = await best(fen, 20, 8, true);
  if (evalCache.size > 200) {
    const firstKey = evalCache.keys().next().value;
    evalCache.delete(firstKey);
  }
  evalCache.set(fen, res);
  return res;
}

export async function evaluateDeviationSafe(fenBefore, playedMove, expectedMove, shouldAbort = () => false) {
  if (!isEngineSafeForMentor() || shouldAbort()) return null;
  engineBusy = true;
  try {
    const before = await evalPositionFast(fenBefore);
    if (shouldAbort()) return null;
    const after = await evalPositionFast(playedMove.after);
    if (shouldAbort()) return null;

    const sign = playedMove.color === 'w' ? 1 : -1;
    const loss = Math.max(0, sign * (before.cp - after.cp));
    let refutationReply = null;
    if (after.move && after.move !== '(none)') {
      try {
        refutationReply = new Chess(playedMove.after).move(uciToMoveObj(after.move));
      } catch {
        refutationReply = null;
      }
    }

    return {
      cpBefore: before.cp,
      cpAfter: after.cp,
      loss,
      bestBeforeUci: before.move,
      refutationReply
    };
  } catch {
    return null;
  } finally {
    engineBusy = false;
  }
}

function formatEvalDelta(engineEval, color) {
  if (!engineEval) return '';
  const sign = color === 'w' ? 1 : -1;
  const cpAfterForPlayer = sign * engineEval.cpAfter;
  if (Math.abs(engineEval.cpAfter) > 9000) {
    return cpAfterForPlayer < 0 ? 'Mate contra você' : 'Mate a favor';
  }
  const pawns = (engineEval.loss / 100).toFixed(1).replace('.', ',');
  if (engineEval.loss < 45) return `Avaliação equilibrada (diferença de ${pawns} peão)`;
  return `Queda estimada de ${pawns} peões (Stockfish)`;
}

function buildProgressiveHint(fenBefore, expectedMove, level, notationMode = 'beginner', ply = null) {
  const mode = normalizeNotationMode(notationMode);
  const actor = pieceLabel(expectedMove.piece);
  const concept = explainMovePurpose(fenBefore, expectedMove, true);

  if (level === 1) {
    return {
      level: 1,
      title: 'Dica 1 de 3 · Ideia do lance',
      text: concept,
      html: `<p>${esc(concept)}</p>`,
      shapes: []
    };
  }
  if (level === 2) {
    const originCtx = `coluna ${expectedMove.from[0]}, fileira ${expectedMove.from[1]}`;
    const msg = `Observe ${actor} em ${expectedMove.from} (${originCtx}). ${concept}`;
    return {
      level: 2,
      title: 'Dica 2 de 3 · Qual peça mover',
      text: msg,
      html: `<p>${esc(msg)}</p>`,
      shapes: [{ orig: expectedMove.from, brush: 'yellow' }]
    };
  }
  const info = describeMove(expectedMove, { ply });
  const purpose = explainMovePurpose(fenBefore, expectedMove, false);
  const moveText = formatMoveText(expectedMove, mode, { ply });
  const moveHtml = formatMoveHtml(expectedMove, mode, { ply });
  const originText = `${expectedMove.from} → ${expectedMove.to}`;
  const decodeHtml = mode === 'beginner' && info.tokens.length
    ? `<p class="mentor-not-decode"><strong>Como ler:</strong> ${info.tokens.map(t => `<code>${esc(t.token)}</code> ${esc(t.meaning)}`).join(' · ')}</p>`
    : '';

  return {
    level: 3,
    title: 'Dica 3 de 3 · Lance completo',
    text: `Jogue ${moveText} (${originText}). ${purpose}`,
    html: `<p>Jogue ${moveHtml} (sai de <strong>${esc(originText)}</strong>). ${esc(purpose)}</p>${decodeHtml}`,
    shapes: [{ orig: expectedMove.from, dest: expectedMove.to, brush: 'green' }]
  };
}

function describeOpponentReplyHtml(moveObj, notationMode = 'beginner', ply = null) {
  const mode = normalizeNotationMode(notationMode);
  const info = describeMove(moveObj, { ply });
  const moveHtml = formatMoveHtml(moveObj, mode, { ply });
  const originPart = info.originShort ? ` (sai de ${esc(info.originShort)})` : '';

  if (info.details?.isCastle) {
    const detail = mode === 'beginner' && info.originShort ? ` (${esc(info.originShort)})` : '';
    return `O adversário fez ${moveHtml}${detail} para proteger o rei. Sua vez!`;
  }
  if (info.details?.isCapture) {
    const detail = mode === 'advanced' ? '' : originPart;
    return `O adversário jogou ${moveHtml}${detail}. Como você responde nesta variante?`;
  }
  if (mode === 'advanced') {
    return `O adversário respondeu com ${moveHtml}. Sua vez de continuar a linha!`;
  }
  return `O adversário respondeu com ${moveHtml}${originPart}. Sua vez de continuar a linha!`;
}

export async function openMentor(options = {}) {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  if (!modal || !content) return;

  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  const prefs = readPrefs();
  let selectedTeacherId = options.teacherId || prefs.teacherId;
  let selectedColor = options.color === 'b' ? 'b' : (options.color === 'w' ? 'w' : prefs.color);
  let notationMode = normalizeNotationMode(options.notationMode || prefs.notationMode);
  let notationGuideOpen = false;
  let statusFilter = 'all';
  let queryText = options.query || '';
  let visibleLimit = 30;
  let view = 'explorer'; // 'explorer' | 'session' | 'continuation'
  let catalog = [];
  let closed = false;
  let continuationCtrl = null;

  // Session state
  let board = null;
  let sessionToken = 0;
  let analysisToken = 0;
  let autoMoveTimer = null;
  let currentEntry = null;
  let currentResults = [];
  let game = null;
  let ply = 0;
  let playerStep = 0;
  let playerTotal = 0;
  let hintLevel = 0;
  let mistakes = 0;
  let hintsUsed = 0;
  let completed = false;
  let deviation = null;
  let aiNote = '';
  let aiLoading = false;
  let lastEvent = { type: 'intro' };
  let activeTipTarget = null;

  const getTeacher = () => mentorData.teachers.find(t => t.id === selectedTeacherId) || mentorData.teachers[0];

  function destroyContinuation() {
    if (continuationCtrl) {
      try { continuationCtrl.destroy(); } catch {}
      continuationCtrl = null;
    }
    const contEl = document.getElementById('mentorContinuation');
    if (contEl) {
      contEl.hidden = true;
      contEl.replaceChildren();
    }
  }

  function clearTimersAndBoard() {
    if (autoMoveTimer) {
      clearTimeout(autoMoveTimer);
      autoMoveTimer = null;
    }
    sessionToken++;
    analysisToken++;
    if (board) {
      try { board.destroy(); } catch {}
      board = null;
    }
  }

  function hideNotationTooltip() {
    const tipEl = document.getElementById('mentorNotationTooltip');
    if (tipEl) tipEl.hidden = true;
    if (activeTipTarget) {
      activeTipTarget.removeAttribute('aria-describedby');
      activeTipTarget = null;
    }
  }

  function showNotationTooltip(target) {
    if (closed || notationMode === 'advanced') return hideNotationTooltip();
    const tip = target?.getAttribute?.('data-notation-tip');
    const tipEl = document.getElementById('mentorNotationTooltip');
    const appEl = document.getElementById('mentorApp');
    if (!tip || !tipEl || !appEl) return hideNotationTooltip();

    if (activeTipTarget && activeTipTarget !== target) {
      activeTipTarget.removeAttribute('aria-describedby');
    }
    activeTipTarget = target;
    target.setAttribute('aria-describedby', 'mentorNotationTooltip');
    tipEl.textContent = tip;
    tipEl.hidden = false;

    const appRect = appEl.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const maxLeft = Math.max(8, appRect.width - tipRect.width - 8);
    const desiredLeft = (tRect.left - appRect.left) + (tRect.width / 2) - (tipRect.width / 2);
    const left = Math.max(8, Math.min(maxLeft, desiredLeft));

    let top = (tRect.top - appRect.top) - tipRect.height - 8;
    if (top < 6) {
      top = Math.min(appRect.height - tipRect.height - 6, (tRect.bottom - appRect.top) + 8);
    }
    tipEl.style.left = `${Math.round(left)}px`;
    tipEl.style.top = `${Math.round(Math.max(6, top))}px`;
  }

  function cleanup() {
    if (closed) return;
    closed = true;
    hideNotationTooltip();
    destroyContinuation();
    clearTimersAndBoard();
    window.removeEventListener('keydown', onKeyDown);
    if (activeCleanup === cleanup) activeCleanup = null;
  }

  function onKeyDown(e) {
    if (closed || !modal.open) return;
    if (e.key === 'Escape' && activeTipTarget) {
      hideNotationTooltip();
    }
    if (view === 'session' && deviation && (e.key === 'r' || e.key === 'R')) {
      if (document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        retryAfterDeviation();
      }
    }
  }

  activeCleanup = cleanup;
  window.addEventListener('keydown', onKeyDown);
  modal.addEventListener('close', cleanup, { once: true });

  content.innerHTML = `
    <div id="mentorApp" class="mentor-app" data-notation-mode="${esc(notationMode)}">
      <div class="mentor-topbar">
        <div class="mentor-brand">
          <div id="mentorTopAvatar" class="mentor-top-avatar"></div>
          <div class="mentor-brand-copy">
            <span class="eyebrow">Professores com IA · Offline + Ollama opcional</span>
            <h2>Treino Guiado de Aberturas e Defesas</h2>
          </div>
        </div>
        <div class="mentor-top-right">
          <div class="mentor-notation-bar" role="group" aria-label="Modo de notação">
            <button type="button" data-notation="beginner" id="mentorNotBeginner" title="${esc(NOTATION_MODE_META.beginner.description)}">Iniciante</button>
            <button type="button" data-notation="intermediate" id="mentorNotIntermediate" title="${esc(NOTATION_MODE_META.intermediate.description)}">Intermediário</button>
            <button type="button" data-notation="advanced" id="mentorNotAdvanced" title="${esc(NOTATION_MODE_META.advanced.description)}">SAN</button>
            <button type="button" id="mentorNotHelpBtn" class="mentor-not-help-btn" aria-expanded="false" aria-controls="mentorNotationGuide" aria-label="Guia de notação" title="Entender siglas e números da notação">?</button>
          </div>
          <div id="mentorProgressKpi" class="mentor-kpi"></div>
        </div>
      </div>

      <div id="mentorNotationGuide" class="mentor-notation-guide" hidden></div>
      <div id="mentorNotationTooltip" class="mentor-not-tooltip" role="tooltip" hidden></div>

      <div id="mentorExplorer" class="mentor-explorer">
        <div id="mentorTeachers" class="mentor-teachers" role="radiogroup" aria-label="Escolher professor"></div>

        <div class="mentor-search-panel">
          <div class="mentor-search-row">
            <div class="mentor-input-wrap">
              <input id="mentorQuery" type="search" placeholder="Ex.: quero aprender defesa siciliana de pretas, C50, sistema londres, defesa sólida contra e4…" aria-label="Buscar abertura ou perguntar ao professor">
              <button type="button" id="mentorClearQuery" class="mentor-clear-btn" aria-label="Limpar busca" hidden>×</button>
            </div>
            <div class="mentor-color-toggle" role="group" aria-label="Cor para treinar">
              <button type="button" data-color="w" id="mentorColorW">♔ Brancas</button>
              <button type="button" data-color="b" id="mentorColorB">♚ Pretas</button>
            </div>
          </div>

          <div class="mentor-quick-row" id="mentorQuickTopics" aria-label="Sugestões rápidas"></div>

          <div class="mentor-filter-bar">
            <div id="mentorStatusFilters" class="mentor-chips" role="group" aria-label="Filtrar variantes"></div>
            <span id="mentorResultCount" class="mentor-count" role="status"></span>
          </div>

          <div id="mentorIntentBanner" class="mentor-intent" hidden></div>
        </div>

        <div id="mentorVariants" class="mentor-variants" role="list"></div>
        <div id="mentorMoreWrap" class="mentor-more-wrap" hidden>
          <button type="button" id="mentorShowMore">Mostrar mais variantes</button>
        </div>
      </div>

      <div id="mentorSession" class="mentor-session" hidden>
        <div class="mentor-board-col">
          <div class="mentor-session-head">
            <button type="button" id="mentorBack" class="mentor-back-btn">← Explorar</button>
            <div class="mentor-line-meta">
              <span id="mentorLineEco" class="mentor-eco-badge"></span>
              <h3 id="mentorLineTitle"></h3>
            </div>
            <div class="mentor-session-color" role="group" aria-label="Alternar cor na sessão">
              <button type="button" id="mentorSessW" data-sess-color="w">Brancas</button>
              <button type="button" id="mentorSessB" data-sess-color="b">Pretas</button>
            </div>
          </div>

          <div class="mentor-board-frame">
            <div id="mentorBoard" class="mentor-board"></div>
          </div>

          <div class="mentor-progress-strip">
            <div class="mentor-step-row">
              <span id="mentorStepLabel"></span>
              <span id="mentorSavedBadge" class="mentor-saved-badge"></span>
            </div>
            <div class="mentor-bar" aria-hidden="true"><span id="mentorBarFill"></span></div>
            <div id="mentorMoveTrail" class="mentor-move-trail" aria-label="Sequência de lances da linha"></div>
          </div>
        </div>

        <div class="mentor-coach-col">
          <div id="mentorTeacherBanner" class="mentor-teacher-banner"></div>
          <div id="mentorGuideBox" class="mentor-guide-box"></div>

          <div id="mentorFeedback" class="mentor-feedback" role="status"></div>

          <div id="mentorDeviationTools" class="mentor-dev-tools" hidden>
            <button type="button" id="mentorRetry" class="primary">Tentar de novo</button>
            <button type="button" id="mentorShowThreat">Ver ameaça</button>
            <button type="button" id="mentorCompare">Comparar com a linha</button>
          </div>

          <div id="mentorCompleteTools" class="mentor-complete-tools" hidden>
            <button type="button" id="mentorContinuePlay" class="primary mentor-continue-cta">Continuar jogando com <span id="mentorContinueTeacher"></span></button>
            <div class="mentor-complete-secondary">
              <button type="button" id="mentorRepeatLine">Repetir linha</button>
              <button type="button" id="mentorFlipColor">Inverter cor</button>
              <button type="button" id="mentorNextVariant">Próxima variante</button>
            </div>
          </div>

          <div id="mentorAiBox" class="mentor-ai-box" hidden></div>

          <div class="mentor-action-bar">
            <button type="button" id="mentorHint">Dica (1/3)</button>
            <button type="button" id="mentorPlayFromHere" class="mentor-play-here-btn" title="Continuar jogando livremente com o professor a partir desta posição">Jogar daqui</button>
            <button type="button" id="mentorRestart">Reiniciar</button>
            <button type="button" id="mentorAiExplain" title="Explicação opcional com IA local via Ollama">Explicar com IA</button>
          </div>
        </div>
      </div>

      <div id="mentorContinuation" class="mentor-continuation" hidden></div>
    </div>
  `;

  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;

  const el = id => document.getElementById(id);

  function renderNotationControls() {
    const appEl = el('mentorApp');
    if (appEl) appEl.dataset.notationMode = notationMode;
    const map = [
      ['mentorNotBeginner', 'beginner'],
      ['mentorNotIntermediate', 'intermediate'],
      ['mentorNotAdvanced', 'advanced']
    ];
    for (const [id, mode] of map) {
      const btn = el(id);
      if (!btn) continue;
      const active = notationMode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const helpBtn = el('mentorNotHelpBtn');
    if (helpBtn) {
      helpBtn.classList.toggle('active', notationGuideOpen);
      helpBtn.setAttribute('aria-expanded', String(notationGuideOpen));
    }
  }

  function renderNotationGuide() {
    const guideEl = el('mentorNotationGuide');
    if (!guideEl) return;
    guideEl.hidden = !notationGuideOpen;
    if (!notationGuideOpen) return;
    let sampleMove = null;
    if (view === 'continuation' && continuationCtrl) {
      sampleMove = continuationCtrl.getLastMove();
    } else if (view === 'session' && game) {
      const hist = game.history({ verbose: true });
      sampleMove = hist.length ? hist.at(-1) : null;
    }
    guideEl.innerHTML = renderNotationGuideHtml(sampleMove);
  }

  function setNotationMode(nextMode) {
    const normalized = normalizeNotationMode(nextMode);
    if (normalized === notationMode) return;
    notationMode = normalized;
    savePrefs({ notationMode });
    hideNotationTooltip();
    renderNotationControls();
    if (deviation) {
      deviation.offline = analyzeDeviationOffline(
        deviation.fenBefore,
        deviation.playedMove,
        deviation.expectedMove,
        book,
        deviation.ply,
        notationMode
      );
    }
    if (view === 'continuation' && continuationCtrl) {
      continuationCtrl.setNotationMode(notationMode);
    } else if (view === 'session' && currentEntry) {
      renderSessionUI();
    } else {
      renderExplorerResults();
    }
    renderNotationGuide();
  }

  function renderLastEventHtml() {
    const teacher = getTeacher();
    if (!lastEvent || lastEvent.type === 'intro') {
      return esc(teacher.voice.sessionIntro);
    }
    if (lastEvent.type === 'retry') {
      return 'Posição restaurada! Tente novamente o lance da linha (ou use a Dica gradual).';
    }
    if (lastEvent.type === 'opponent' && lastEvent.move) {
      return describeOpponentReplyHtml(lastEvent.move, notationMode, lastEvent.ply);
    }
    if (lastEvent.type === 'correct' && lastEvent.move) {
      const mv = lastEvent.move;
      const info = describeMove(mv, { ply: lastEvent.ply });
      const moveHtml = formatMoveHtml(mv, notationMode, { ply: lastEvent.ply });
      const originBit = notationMode === 'beginner' && info.originShort
        ? ` (${esc(info.originShort)})`
        : '';
      return `${esc(lastEvent.praise)} ${moveHtml}${originBit}: ${esc(explainMovePurpose(lastEvent.fenBefore, mv, false))}`;
    }
    return esc(teacher.voice.sessionIntro);
  }

  function updateHeaderKpi() {
    const teacher = getTeacher();
    el('mentorTopAvatar').innerHTML = teacherAvatarSvg(teacher);
    const prog = readMentorProgress();
    const entries = Object.values(prog);
    const trained = entries.filter(p => p.bestStep > 0 || p.completed).length;
    const mastered = entries.filter(p => p.completed).length;
    el('mentorProgressKpi').innerHTML = `
      <div class="mentor-kpi-item"><span>Treinadas</span><strong>${trained}</strong></div>
      <div class="mentor-kpi-item"><span>Dominadas</span><strong>${mastered}</strong></div>
    `;
  }

  function renderTeachers() {
    const box = el('mentorTeachers');
    box.replaceChildren();
    for (const t of mentorData.teachers) {
      const active = t.id === selectedTeacherId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mentor-teacher-card' + (active ? ' active' : '');
      btn.dataset.teacherId = t.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(active));
      btn.innerHTML = `
        <span class="mentor-t-avatar">${teacherAvatarSvg(t)}</span>
        <span class="mentor-t-info">
          <strong>${esc(t.name)}</strong>
          <em>${esc(t.specialty)}</em>
          <small>${esc(t.level)}</small>
        </span>
      `;
      btn.onclick = () => {
        selectedTeacherId = t.id;
        savePrefs({ teacherId: t.id });
        updateHeaderKpi();
        renderTeachers();
        renderQuickTopics();
        renderExplorerResults();
      };
      box.append(btn);
    }
  }

  function renderColorToggle() {
    el('mentorColorW').classList.toggle('active', selectedColor === 'w');
    el('mentorColorB').classList.toggle('active', selectedColor === 'b');
    el('mentorColorW').setAttribute('aria-pressed', String(selectedColor === 'w'));
    el('mentorColorB').setAttribute('aria-pressed', String(selectedColor === 'b'));
  }

  function renderQuickTopics() {
    const box = el('mentorQuickTopics');
    box.replaceChildren();
    const teacher = getTeacher();
    const combined = [
      ...teacher.recommendedQueries.map(q => ({ ...q, featured: true })),
      ...mentorData.quickTopics.filter(t => !teacher.recommendedQueries.some(r => normalize(r.label) === normalize(t.label))).slice(0, 6)
    ];

    for (const topic of combined) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mentor-topic-pill' + (topic.featured ? ' featured' : '');
      btn.textContent = topic.label;
      btn.title = topic.hint || `Treinar ${topic.label}`;
      btn.onclick = () => {
        queryText = topic.query;
        el('mentorQuery').value = topic.query;
        if (topic.color) {
          selectedColor = topic.color;
          savePrefs({ color: selectedColor });
          renderColorToggle();
        }
        visibleLimit = 30;
        renderExplorerResults();
      };
      box.append(btn);
    }
  }

  function renderStatusFilters() {
    const box = el('mentorStatusFilters');
    box.replaceChildren();
    const filters = [
      ['all', 'Todas'],
      ['beginner', 'Iniciantes (curtas)'],
      ['in_progress', 'Em andamento'],
      ['completed', 'Dominadas']
    ];
    for (const [id, label] of filters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mentor-chip' + (statusFilter === id ? ' active' : '');
      btn.dataset.filter = id;
      btn.setAttribute('aria-pressed', String(statusFilter === id));
      btn.textContent = label;
      btn.onclick = () => {
        statusFilter = id;
        visibleLimit = 30;
        renderStatusFilters();
        renderExplorerResults();
      };
      box.append(btn);
    }
  }

  function renderExplorerResults(applyDetectedColor = false) {
    const teacher = getTeacher();
    const progressMap = readMentorProgress();
    const initialParsed = parseNaturalQuery(queryText);

    // Only auto-sync color when the natural language query itself changed
    if (applyDetectedColor && initialParsed.detectedColor && initialParsed.detectedColor !== selectedColor) {
      selectedColor = initialParsed.detectedColor;
      savePrefs({ color: selectedColor });
      renderColorToggle();
    }

    const { parsed, results } = searchCatalog(catalog, queryText, {
      teacher,
      color: selectedColor,
      statusFilter,
      progressMap
    });

    currentResults = results;
    el('mentorClearQuery').hidden = !queryText;

    const intentBox = el('mentorIntentBanner');
    if (queryText.trim()) {
      const parts = [];
      if (parsed.ecos.length) parts.push(`ECO ${parsed.ecos.join(', ')}`);
      if (parsed.matchedAliases.length) {
        const names = [...new Set(parsed.matchedAliases.flatMap(a => a.terms.slice(0, 1)))].slice(0, 3);
        parts.push(names.join(' / '));
      } else if (parsed.words.length) {
        parts.push(`"${parsed.words.join(' ')}"`);
      }
      if (parsed.detectedColor) {
        parts.push(parsed.detectedColor === 'w' ? 'jogando de Brancas' : 'jogando de Pretas');
      }
      if (parsed.preferBeginner) parts.push('priorizando linhas mais curtas para iniciantes');
      intentBox.hidden = false;
      intentBox.innerHTML = `<strong>${esc(teacher.shortName)}:</strong> Entendi seu pedido (${esc(parts.join(' · ') || queryText)}) — encontrei <b>${results.length}</b> ${results.length === 1 ? 'variante real' : 'variantes reais'} em <code>lines.json</code>.`;
    } else {
      intentBox.hidden = false;
      intentBox.innerHTML = `<strong>${esc(teacher.name)}:</strong> ${esc(teacher.voice.greeting)}`;
    }

    el('mentorResultCount').textContent = `${results.length} ${results.length === 1 ? 'variante' : 'variantes'} · jogando de ${selectedColor === 'w' ? 'Brancas' : 'Pretas'}`;

    const grid = el('mentorVariants');
    grid.replaceChildren();

    if (!results.length) {
      const empty = document.createElement('div');
      empty.className = 'mentor-empty';
      empty.innerHTML = `<p>Nenhuma variante encontrada com esses critérios.</p><small>Tente buscar por nome (ex.: Italiana, Siciliana, Londres, Caro-Kann) ou código ECO (ex.: C50, B12, D02).</small>`;
      grid.append(empty);
      el('mentorMoreWrap').hidden = true;
      return;
    }

    const slice = results.slice(0, visibleLimit);
    for (const entry of slice) {
      const prog = progressMap[progressKey(entry.id, selectedColor)];
      const totalForColor = countPlayerMoves(entry.moves, selectedColor);
      let badgeHtml = '';
      if (prog?.completed) {
        badgeHtml = `<span class="mentor-prog-pill done">${prog.clean ? '★ Dominada' : '✓ Concluída'}</span>`;
      } else if (prog && prog.bestStep > 0) {
        badgeHtml = `<span class="mentor-prog-pill wip">${Math.min(prog.bestStep, totalForColor)}/${totalForColor} lances</span>`;
      }

      const diffLabel = entry.difficulty === 'essencial' ? 'Essencial' : entry.difficulty === 'intermediaria' ? 'Intermediária' : 'Profunda';
      const entryMoves = getEntryMoves(entry);
      const lineTip = buildLineTooltip(entryMoves, 6);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mentor-variant-card' + (prog?.completed ? ' is-done' : '');
      card.dataset.lineId = entry.id;
      card.dataset.eco = entry.eco;
      if (notationMode === 'intermediate' && lineTip) {
        card.dataset.notationTip = lineTip;
        card.title = lineTip;
      }
      card.setAttribute('role', 'listitem');
      card.innerHTML = `
        <div class="mentor-v-top">
          <span class="mentor-eco-badge">${esc(entry.eco || 'ECO')}</span>
          <span class="mentor-diff-tag diff-${entry.difficulty}">${diffLabel}</span>
          ${badgeHtml}
        </div>
        <strong class="mentor-v-title">${esc(entry.family)}</strong>
        <span class="mentor-v-sub">${esc(entry.variant)}</span>
        <div class="mentor-v-moves mode-${esc(notationMode)}"${lineTip && notationMode !== 'advanced' ? ` title="${esc(lineTip)}"` : ''}>${formatEntryMovesHtml(entry, notationMode)}</div>
        <div class="mentor-v-foot">
          <span>${totalForColor} ${totalForColor === 1 ? 'lance seu' : 'lances seus'} (${entry.plyCount} no total)</span>
          <em>Treinar →</em>
        </div>
      `;
      card.onclick = () => startSession(entry, selectedColor);
      grid.append(card);
    }

    const moreWrap = el('mentorMoreWrap');
    moreWrap.hidden = results.length <= visibleLimit;
    if (!moreWrap.hidden) {
      el('mentorShowMore').textContent = `Mostrar mais (${results.length - visibleLimit} restantes)`;
    }
  }

  function showExplorer() {
    hideNotationTooltip();
    destroyContinuation();
    clearTimersAndBoard();
    view = 'explorer';
    el('mentorExplorer').hidden = false;
    el('mentorSession').hidden = true;
    el('mentorContinuation').hidden = true;
    updateHeaderKpi();
    renderExplorerResults();
    renderNotationGuide();
  }

  function startContinuationFromLesson() {
    if (closed || !currentEntry || !game || deviation) return;
    hideNotationTooltip();
    clearTimersAndBoard();
    destroyContinuation();

    const fen = game.fen();
    const openingMoves = game.history({ verbose: true });
    const teacher = getTeacher();

    view = 'continuation';
    el('mentorExplorer').hidden = true;
    el('mentorSession').hidden = true;
    const contEl = el('mentorContinuation');
    contEl.hidden = false;

    continuationCtrl = mountContinuation(contEl, {
      fen,
      openingMoves,
      playerColor: selectedColor,
      teacher,
      teacherAvatarHtml: teacherAvatarSvg(teacher),
      entry: currentEntry,
      notationMode,
      onBackToLesson: returnToLessonFromContinuation,
      onBackToExplorer: showExplorer,
      onGameChange: renderNotationGuide
    });
    renderNotationGuide();
  }

  function returnToLessonFromContinuation() {
    destroyContinuation();
    if (closed || !currentEntry || !game) return showExplorer();
    hideNotationTooltip();
    view = 'session';
    el('mentorExplorer').hidden = true;
    el('mentorContinuation').hidden = true;
    el('mentorSession').hidden = false;
    renderSessionUI();
    syncBoard();
    if (!completed && !deviation && game.turn() !== selectedColor && ply < currentEntry.moves.length) {
      scheduleOpponentMove();
    }
  }

  function startSession(entry, color = selectedColor) {
    hideNotationTooltip();
    destroyContinuation();
    clearTimersAndBoard();
    view = 'session';
    selectedColor = color;
    savePrefs({ color });
    renderColorToggle();

    currentEntry = entry;
    game = new Chess();
    ply = 0;
    playerStep = 0;
    playerTotal = countPlayerMoves(entry.moves, selectedColor);
    hintLevel = 0;
    mistakes = 0;
    hintsUsed = 0;
    completed = false;
    deviation = null;
    aiNote = '';
    aiLoading = false;
    lastEvent = { type: 'intro' };

    saveLineProgress(entry, selectedColor, {
      step: 0,
      totalSteps: playerTotal,
      completed: false,
      bumpAttempt: true,
      teacherId: selectedTeacherId
    });
    updateHeaderKpi();

    el('mentorExplorer').hidden = true;
    el('mentorContinuation').hidden = true;
    el('mentorSession').hidden = false;
    el('mentorLineEco').textContent = entry.eco || 'ECO';
    el('mentorLineTitle').textContent = `${entry.family}${entry.variant && entry.variant !== 'Linha principal' ? ' · ' + entry.variant : ''}`;
    el('mentorSessW').classList.toggle('active', selectedColor === 'w');
    el('mentorSessB').classList.toggle('active', selectedColor === 'b');
    el('mentorSessW').setAttribute('aria-pressed', String(selectedColor === 'w'));
    el('mentorSessB').setAttribute('aria-pressed', String(selectedColor === 'b'));

    const teacher = getTeacher();
    el('mentorTeacherBanner').innerHTML = `
      <span class="mentor-banner-avatar">${teacherAvatarSvg(teacher)}</span>
      <div class="mentor-banner-copy">
        <strong>${esc(teacher.name)}</strong>
        <span>${esc(teacher.title)}</span>
      </div>
    `;
    el('mentorGuideBox').innerHTML = `<strong>Ideia da abertura:</strong> ${esc(getFamilyGuide(entry.title))}`;

    renderSessionUI();
    syncBoard();

    if (playerTotal === 0) {
      completeLine();
    } else if (game.turn() !== selectedColor) {
      scheduleOpponentMove();
    }
  }

  function syncBoard() {
    if (closed || !currentEntry) return;
    const orientation = selectedColor === 'w' ? 'white' : 'black';

    let fenToShow = game.fen();
    let turnColor = game.turn() === 'w' ? 'white' : 'black';
    let check = game.inCheck();
    let lastMove;
    let canMove = !completed && !deviation && game.turn() === selectedColor;
    let shapes = [];

    if (deviation) {
      if (deviation.previewMode === 'compare') {
        const beforePos = new Chess(deviation.fenBefore);
        fenToShow = deviation.fenBefore;
        turnColor = beforePos.turn() === 'w' ? 'white' : 'black';
        check = beforePos.inCheck();
        shapes = [
          { orig: deviation.playedMove.from, dest: deviation.playedMove.to, brush: 'red' },
          { orig: deviation.expectedMove.from, dest: deviation.expectedMove.to, brush: 'green' }
        ];
      } else if (deviation.previewMode === 'threat') {
        const ref = deviation.engineEval?.refutationReply || deviation.offline.threatReply;
        if (ref) {
          const threatPos = new Chess(ref.after);
          fenToShow = ref.after;
          turnColor = threatPos.turn() === 'w' ? 'white' : 'black';
          check = threatPos.inCheck();
          lastMove = [ref.from, ref.to];
          shapes = [{ orig: ref.from, dest: ref.to, brush: 'red' }];
        } else {
          const afterPos = new Chess(deviation.afterPlayedFen);
          fenToShow = deviation.afterPlayedFen;
          turnColor = afterPos.turn() === 'w' ? 'white' : 'black';
          check = afterPos.inCheck();
          lastMove = [deviation.playedMove.from, deviation.playedMove.to];
        }
      } else {
        const afterPos = new Chess(deviation.afterPlayedFen);
        fenToShow = deviation.afterPlayedFen;
        turnColor = afterPos.turn() === 'w' ? 'white' : 'black';
        check = afterPos.inCheck();
        lastMove = [deviation.playedMove.from, deviation.playedMove.to];
        const ref = deviation.engineEval?.refutationReply || deviation.offline.threatReply;
        if (ref && (deviation.offline.verdict === 'blunder' || deviation.offline.verdict === 'imprecision' || (deviation.engineEval && deviation.engineEval.loss >= 45))) {
          shapes = [{ orig: ref.from, dest: ref.to, brush: 'red' }];
        } else {
          shapes = [{ orig: deviation.playedMove.from, dest: deviation.playedMove.to, brush: 'yellow' }];
        }
      }
      canMove = false;
    } else {
      const hist = game.history({ verbose: true });
      const last = hist.at(-1);
      if (last) lastMove = [last.from, last.to];
      if (hintLevel > 0 && ply < currentEntry.moves.length) {
        const exp = new Chess(game.fen()).move(uciToMoveObj(currentEntry.moves[ply]));
        if (exp) {
          shapes = buildProgressiveHint(game.fen(), exp, hintLevel, notationMode, ply).shapes;
        }
      }
    }

    const dests = new Map();
    if (canMove) {
      for (const m of game.moves({ verbose: true })) {
        if (!dests.has(m.from)) dests.set(m.from, []);
        dests.get(m.from).push(m.to);
      }
    }

    const cfg = {
      fen: fenToShow,
      orientation,
      turnColor,
      check,
      lastMove,
      premovable: { enabled: false },
      drawable: { enabled: true },
      movable: {
        free: false,
        color: canMove ? orientation : undefined,
        dests,
        events: { after: onPlayerMove }
      }
    };

    if (board) board.set(cfg);
    else board = Chessground(el('mentorBoard'), cfg);
    board.setAutoShapes(shapes);
  }

  function renderMoveTrail() {
    const box = el('mentorMoveTrail');
    const hist = game.history({ verbose: true });
    const parts = [];
    for (let i = 0; i < currentEntry.moves.length; i++) {
      const moveNum = Math.floor(i / 2) + 1;
      const turnColor = i % 2 === 0 ? 'w' : 'b';
      if (i < hist.length) {
        const compactBlack = notationMode === 'advanced' && i > 0 && hist[i].color === 'b' && hist[i - 1].color === 'w';
        parts.push(formatMoveHtml(hist[i], notationMode, {
          ply: i,
          className: 'trail-done',
          compactBlack
        }));
      } else if (i === ply) {
        const nowPrefix = turnColor === 'w' ? `${moveNum}. ` : `${moveNum}... `;
        const nowTip = `Lance ${moveNum} das ${turnColor === 'w' ? 'Brancas' : 'Pretas'} — sua vez de jogar`;
        parts.push(`<span class="trail-now" title="${esc(nowTip)}">${nowPrefix}?</span>`);
      } else {
        const todoPrefix = turnColor === 'w' ? `${moveNum}. ` : '';
        parts.push(`<span class="trail-todo">${todoPrefix}•</span>`);
      }
    }
    const sep = notationMode === 'beginner' ? '<span class="not-sep" aria-hidden="true"> · </span>' : ' ';
    box.className = `mentor-move-trail mode-${notationMode}`;
    box.innerHTML = parts.join(sep);
    box.scrollTop = box.scrollHeight;
  }

  function renderSessionUI() {
    if (closed || !currentEntry) return;
    hideNotationTooltip();
    const teacher = getTeacher();
    const prog = readMentorProgress()[progressKey(currentEntry.id, selectedColor)];
    const pct = playerTotal ? Math.round((playerStep / playerTotal) * 100) : 100;
    const currentMoveNumber = game.moveNumber();
    const currentTurnLabel = game.turn() === 'w' ? 'Brancas' : 'Pretas';

    el('mentorStepLabel').textContent = completed
      ? `Linha concluída · ${playerTotal}/${playerTotal} lances`
      : `Seu progresso: ${playerStep} de ${playerTotal} ${playerTotal === 1 ? 'lance' : 'lances'} · Lance ${currentMoveNumber} (${currentTurnLabel})`;
    el('mentorBarFill').style.width = `${pct}%`;

    const savedBadge = el('mentorSavedBadge');
    if (prog?.completed) {
      savedBadge.textContent = prog.clean ? '★ Dominada (salva)' : '✓ Concluída (salva)';
      savedBadge.className = 'mentor-saved-badge done';
    } else if (prog && prog.bestStep > 0) {
      savedBadge.textContent = `Recorde salvo: ${Math.min(prog.bestStep, playerTotal)}/${playerTotal}`;
      savedBadge.className = 'mentor-saved-badge';
    } else {
      savedBadge.textContent = 'Progresso salvo automaticamente';
      savedBadge.className = 'mentor-saved-badge';
    }

    renderMoveTrail();
    renderNotationGuide();

    const fb = el('mentorFeedback');
    const devTools = el('mentorDeviationTools');
    const completeTools = el('mentorCompleteTools');

    if (completed) {
      const playedMoves = game.history({ verbose: true });
      const lineHtml = playedMoves.length
        ? formatLineHtml(playedMoves, notationMode)
        : formatEntryMovesHtml(currentEntry, notationMode);
      const contTeacherEl = el('mentorContinueTeacher');
      if (contTeacherEl) contTeacherEl.textContent = teacher.shortName;
      fb.className = 'mentor-feedback tone-success';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill success">✓ Linha concluída</span>
          <small>${mistakes === 0 && hintsUsed === 0 ? 'Sem desvios nem dicas!' : `${mistakes} ${mistakes === 1 ? 'desvio' : 'desvios'} · ${hintsUsed} ${hintsUsed === 1 ? 'dica' : 'dicas'}`}</small>
        </div>
        <p>${esc(teacher.voice.complete)}</p>
        <p class="mentor-fb-continue-hint">Pronto para jogar a partida real a partir daqui? Clique em <strong>Continuar jogando com ${esc(teacher.shortName)}</strong> para seguir com comentários a cada lance!</p>
        <p class="mentor-fb-sub">Linha completa: <span class="mentor-complete-line">${lineHtml}</span></p>
      `;
      devTools.hidden = true;
      completeTools.hidden = false;
    } else if (deviation) {
      const { offline, engineEval, playedMove } = deviation;
      let effectiveVerdict = offline.verdict;
      let effectiveHeadline = offline.headline;
      let engineDetail = '';
      let refutationHtml = '';

      if (engineEval) {
        engineDetail = formatEvalDelta(engineEval, playedMove.color);
        if (offline.verdict !== 'blunder') {
          if (engineEval.loss >= 120 || (Math.abs(engineEval.cpAfter) > 9000 && (playedMove.color === 'w' ? engineEval.cpAfter < 0 : engineEval.cpAfter > 0))) {
            effectiveVerdict = 'blunder';
            effectiveHeadline = 'Desvio tático perigoso';
          } else if (engineEval.loss >= 45 && offline.verdict !== 'book') {
            effectiveVerdict = 'imprecision';
            effectiveHeadline = 'Imprecisão fora da linha';
          } else if (engineEval.loss < 45 && offline.verdict !== 'book') {
            effectiveVerdict = 'alternative';
            effectiveHeadline = 'Alternativa jogável (fora desta linha)';
          }
        }
        if (engineEval.refutationReply) {
          const r = engineEval.refutationReply;
          const cap = r.captured ? ` capturando ${pieceLabel(r.captured, true)}` : '';
          const rHtml = formatMoveHtml(r, notationMode, { ply: deviation.ply + 1 });
          refutationHtml = `Resposta principal do adversário (Stockfish): ${rHtml} (${esc(r.from)} → ${esc(r.to)})${esc(cap)}.`;
        }
      } else if (offline.threatReply) {
        const r = offline.threatReply;
        const rHtml = formatMoveHtml(r, notationMode, { ply: deviation.ply + 1 });
        refutationHtml = `Ameaça imediata: ${rHtml} (${esc(r.from)} → ${esc(r.to)}).`;
      }

      const teacherComment = effectiveVerdict === 'blunder'
        ? teacher.voice.blunder
        : effectiveVerdict === 'imprecision'
          ? teacher.voice.imprecision
          : teacher.voice.alternative;

      const toneClass = effectiveVerdict === 'blunder'
        ? 'tone-danger'
        : effectiveVerdict === 'imprecision'
          ? 'tone-warn'
          : 'tone-info';

      const pillClass = effectiveVerdict === 'blunder'
        ? 'danger'
        : effectiveVerdict === 'imprecision'
          ? 'warn'
          : 'info';

      const notesHtml = offline.notes.length
        ? `<p class="mentor-fb-note">${esc(offline.notes.join(' '))}</p>`
        : '';

      const refHtml = refutationHtml
        ? `<div class="mentor-threat-box"><strong>Continuação / Ameaça:</strong> ${refutationHtml}${engineDetail ? ` <em>(${esc(engineDetail)})</em>` : ''}</div>`
        : (engineDetail ? `<div class="mentor-threat-box"><strong>Avaliação:</strong> ${esc(engineDetail)}</div>` : '');

      const pendingEngine = !engineEval && deviation.enginePending
        ? `<small class="mentor-eval-pending">Refinando avaliação tática com Stockfish…</small>`
        : '';

      const playedBadgeHtml = formatMoveHtml(playedMove, notationMode, { ply: deviation.ply });

      fb.className = `mentor-feedback ${toneClass}`;
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill ${pillClass}">${esc(effectiveHeadline)}</span>
          <small>Você jogou ${playedBadgeHtml}</small>
        </div>
        <p class="mentor-fb-voice">${esc(teacherComment)}</p>
        <p><strong>Por quê:</strong> ${offline.primaryReasonHtml || esc(offline.primaryReason)}</p>
        ${refHtml}
        ${notesHtml}
        <p class="mentor-fb-expected">${offline.expectedReasonHtml || esc(offline.expectedReason)}</p>
        ${pendingEngine}
      `;

      devTools.hidden = false;
      completeTools.hidden = true;

      const hasThreat = Boolean(engineEval?.refutationReply || offline.threatReply);
      const threatBtn = el('mentorShowThreat');
      threatBtn.hidden = !hasThreat;
      threatBtn.textContent = deviation.previewMode === 'threat' ? 'Voltar ao seu lance' : 'Ver ameaça';

      const cmpBtn = el('mentorCompare');
      cmpBtn.textContent = deviation.previewMode === 'compare' ? 'Voltar ao seu lance' : 'Comparar com a linha';
    } else if (hintLevel > 0 && ply < currentEntry.moves.length) {
      const exp = new Chess(game.fen()).move(uciToMoveObj(currentEntry.moves[ply]));
      const hint = buildProgressiveHint(game.fen(), exp, hintLevel, notationMode, ply);
      fb.className = 'mentor-feedback tone-hint';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill hint">${esc(hint.title)}</span>
          <small>Lance ${currentMoveNumber} · ${selectedColor === 'w' ? 'Brancas' : 'Pretas'} jogam</small>
        </div>
        ${hint.html || `<p>${esc(hint.text)}</p>`}
      `;
      devTools.hidden = true;
      completeTools.hidden = true;
    } else {
      const waitingOpp = game.turn() !== selectedColor;
      const turnTag = waitingOpp
        ? `Adversário jogando (Lance ${currentMoveNumber})…`
        : `Sua vez · Lance ${currentMoveNumber} (${selectedColor === 'w' ? 'Brancas' : 'Pretas'})`;
      fb.className = 'mentor-feedback tone-neutral';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill neutral">${esc(turnTag)}</span>
          <small>${esc(currentEntry.eco)}</small>
        </div>
        <p>${renderLastEventHtml()}</p>
      `;
      devTools.hidden = true;
      completeTools.hidden = true;
    }

    // Hint button & Play from here button
    const hintBtn = el('mentorHint');
    const nextHint = Math.min(3, hintLevel + 1);
    hintBtn.textContent = hintLevel >= 3 ? 'Seta visível (3/3)' : `Dica (${nextHint}/3)`;
    hintBtn.disabled = completed || Boolean(deviation) || game.turn() !== selectedColor;

    const playHereBtn = el('mentorPlayFromHere');
    if (playHereBtn) {
      playHereBtn.hidden = completed;
      playHereBtn.disabled = Boolean(deviation);
      playHereBtn.title = deviation
        ? 'Resolva o desvio ou clique em Tentar de novo antes de jogar desta posição'
        : `Continuar jogando livremente com ${teacher.shortName} a partir desta posição`;
    }

    // AI explain box
    const aiBox = el('mentorAiBox');
    const aiBtn = el('mentorAiExplain');
    aiBtn.disabled = aiLoading || (completed && !game.history().length);
    if (aiLoading) {
      aiBox.hidden = false;
      aiBox.innerHTML = `<strong>IA local (Ollama) · ${esc(teacher.shortName)}:</strong> Consultando modelo local…`;
    } else if (aiNote) {
      aiBox.hidden = false;
      aiBox.innerHTML = `<strong>Explicação IA (${esc(teacher.shortName)}):</strong> ${esc(aiNote)}`;
    } else {
      aiBox.hidden = true;
    }
  }

  function scheduleOpponentMove() {
    if (closed || !currentEntry || completed) return;
    if (ply >= currentEntry.moves.length) {
      completeLine();
      return;
    }
    if (game.turn() === selectedColor) return;

    const myToken = sessionToken;
    autoMoveTimer = setTimeout(() => {
      autoMoveTimer = null;
      if (closed || myToken !== sessionToken || !currentEntry || completed) return;
      const uci = currentEntry.moves[ply];
      const moved = game.move(uciToMoveObj(uci));
      if (!moved) {
        completeLine();
        return;
      }
      const movedPly = ply;
      ply++;
      hintLevel = 0;
      lastEvent = { type: 'opponent', move: moved, ply: movedPly };
      if (ply >= currentEntry.moves.length) {
        completeLine();
      } else {
        renderSessionUI();
        syncBoard();
      }
    }, 320);
  }

  function completeLine() {
    completed = true;
    deviation = null;
    hintLevel = 0;
    const clean = mistakes === 0 && hintsUsed === 0;
    saveLineProgress(currentEntry, selectedColor, {
      step: playerTotal,
      totalSteps: playerTotal,
      completed: true,
      clean,
      teacherId: selectedTeacherId
    });
    updateHeaderKpi();
    renderSessionUI();
    syncBoard();
  }

  function onPlayerMove(from, to) {
    if (closed || completed || deviation || !currentEntry) return;
    if (ply >= currentEntry.moves.length) return;

    const fenBefore = game.fen();
    const expectedUci = currentEntry.moves[ply];
    const isPromotion = game.get(from)?.type === 'p' && /[18]$/.test(to);
    const chosenPromotion = isPromotion
      ? (from + to === expectedUci.slice(0, 4) && expectedUci[4] ? expectedUci[4] : 'q')
      : undefined;

    const playedUci = from + to + (chosenPromotion || '');

    if (playedUci === expectedUci) {
      const moved = game.move(uciToMoveObj(expectedUci));
      if (!moved) return syncBoard();
      const movedPly = ply;
      ply++;
      playerStep++;
      hintLevel = 0;
      aiNote = '';

      saveLineProgress(currentEntry, selectedColor, {
        step: playerStep,
        totalSteps: playerTotal,
        completed: false,
        teacherId: selectedTeacherId
      });
      updateHeaderKpi();

      const praises = getTeacher().voice.correct;
      const praise = praises[(playerStep - 1) % praises.length];
      lastEvent = { type: 'correct', praise, move: moved, fenBefore, ply: movedPly };

      if (ply >= currentEntry.moves.length) {
        completeLine();
      } else {
        renderSessionUI();
        syncBoard();
        if (game.turn() !== selectedColor) {
          scheduleOpponentMove();
        }
      }
      return;
    }

    // Deviation: analyze concretely without losing current position!
    const clonePlayed = new Chess(fenBefore);
    const playedMove = clonePlayed.move({ from, to, promotion: chosenPromotion });
    if (!playedMove) return syncBoard();

    const cloneExpected = new Chess(fenBefore);
    const expectedMove = cloneExpected.move(uciToMoveObj(expectedUci));
    if (!expectedMove) return syncBoard();

    mistakes++;
    aiNote = '';
    const offline = analyzeDeviationOffline(fenBefore, playedMove, expectedMove, book, ply, notationMode);
    const myAnalysisToken = ++analysisToken;
    const engineCanRun = isEngineSafeForMentor();

    deviation = {
      ply,
      fenBefore,
      playedMove,
      expectedMove,
      afterPlayedFen: playedMove.after,
      offline,
      engineEval: null,
      enginePending: engineCanRun,
      previewMode: 'played',
      analysisToken: myAnalysisToken
    };

    renderSessionUI();
    syncBoard();

    if (engineCanRun) {
      evaluateDeviationSafe(
        fenBefore,
        playedMove,
        expectedMove,
        () => closed || !deviation || deviation.analysisToken !== myAnalysisToken
      ).then(res => {
        if (closed || !deviation || deviation.analysisToken !== myAnalysisToken) return;
        deviation.enginePending = false;
        if (res) deviation.engineEval = res;
        renderSessionUI();
        syncBoard();
      });
    }
  }

  function retryAfterDeviation() {
    if (!deviation) return;
    analysisToken++;
    deviation = null;
    aiNote = '';
    lastEvent = { type: 'retry' };
    renderSessionUI();
    syncBoard();
  }

  async function requestAiExplanation() {
    if (closed || !currentEntry || aiLoading) return;
    const myToken = sessionToken;

    let targetFen = game.fen();
    let targetUci = currentEntry.moves[ply];
    let recentMoves = game.history().slice(-8).join(' ');

    if (deviation) {
      targetFen = deviation.fenBefore;
      targetUci = deviation.expectedMove.lan || currentEntry.moves[ply];
    } else if (completed) {
      const hist = game.history({ verbose: true });
      const last = hist.at(-1);
      if (!last) return;
      targetFen = last.before;
      targetUci = last.lan;
      recentMoves = hist.slice(-9, -1).map(m => m.san).join(' ');
    }

    if (!targetUci) return;

    if (!window.coach || typeof window.coach.explain !== 'function') {
      aiNote = 'Ollama não está conectado neste ambiente. Todas as dicas, análises táticas e explicações didáticas continuam funcionando 100% offline.';
      renderSessionUI();
      return;
    }

    aiLoading = true;
    aiNote = '';
    renderSessionUI();

    try {
      const rawAnswer = await window.coach.explain(targetFen, recentMoves, targetUci);
      if (closed || myToken !== sessionToken) return;
      aiNote = String(rawAnswer || '').trim() || 'Explicação concluída pelo modelo local.';
    } catch {
      if (closed || myToken !== sessionToken) return;
      aiNote = 'Ollama local não está ativo agora. Você pode seguir treinando normalmente offline com as explicações do professor e do Stockfish.';
    } finally {
      if (!closed && myToken === sessionToken) {
        aiLoading = false;
        renderSessionUI();
      }
    }
  }

  // Bind notation mode controls & live hover/focus tooltip
  el('mentorNotBeginner').onclick = () => setNotationMode('beginner');
  el('mentorNotIntermediate').onclick = () => setNotationMode('intermediate');
  el('mentorNotAdvanced').onclick = () => setNotationMode('advanced');
  el('mentorNotHelpBtn').onclick = () => {
    notationGuideOpen = !notationGuideOpen;
    renderNotationControls();
    renderNotationGuide();
  };

  const appRoot = el('mentorApp');
  appRoot.addEventListener('mouseover', (e) => {
    const target = e.target?.closest?.('[data-notation-tip]');
    if (target && appRoot.contains(target)) {
      showNotationTooltip(target);
    }
  });
  appRoot.addEventListener('mouseout', (e) => {
    if (!activeTipTarget) return;
    const leaving = e.target?.closest?.('[data-notation-tip]');
    if (leaving && leaving === activeTipTarget && !leaving.contains(e.relatedTarget)) {
      if (document.activeElement !== activeTipTarget) hideNotationTooltip();
    }
  });
  appRoot.addEventListener('focusin', (e) => {
    const target = e.target?.closest?.('[data-notation-tip]');
    if (target && appRoot.contains(target)) {
      showNotationTooltip(target);
    } else {
      hideNotationTooltip();
    }
  });
  appRoot.addEventListener('focusout', (e) => {
    if (activeTipTarget && (!e.relatedTarget || !activeTipTarget.contains(e.relatedTarget))) {
      hideNotationTooltip();
    }
  });
  appRoot.addEventListener('scroll', hideNotationTooltip, true);

  // Bind explorer events
  el('mentorQuery').value = queryText;
  el('mentorQuery').oninput = () => {
    queryText = el('mentorQuery').value;
    visibleLimit = 30;
    renderExplorerResults(true);
  };
  el('mentorClearQuery').onclick = () => {
    queryText = '';
    el('mentorQuery').value = '';
    visibleLimit = 30;
    renderExplorerResults(false);
    el('mentorQuery').focus();
  };
  el('mentorColorW').onclick = () => {
    selectedColor = 'w';
    savePrefs({ color: 'w' });
    renderColorToggle();
    renderExplorerResults();
  };
  el('mentorColorB').onclick = () => {
    selectedColor = 'b';
    savePrefs({ color: 'b' });
    renderColorToggle();
    renderExplorerResults();
  };
  el('mentorShowMore').onclick = () => {
    visibleLimit += 30;
    renderExplorerResults();
  };

  // Bind session events
  el('mentorBack').onclick = showExplorer;
  el('mentorSessW').onclick = () => {
    if (currentEntry && selectedColor !== 'w') startSession(currentEntry, 'w');
  };
  el('mentorSessB').onclick = () => {
    if (currentEntry && selectedColor !== 'b') startSession(currentEntry, 'b');
  };
  el('mentorRetry').onclick = retryAfterDeviation;
  el('mentorShowThreat').onclick = () => {
    if (!deviation) return;
    deviation.previewMode = deviation.previewMode === 'threat' ? 'played' : 'threat';
    renderSessionUI();
    syncBoard();
  };
  el('mentorCompare').onclick = () => {
    if (!deviation) return;
    deviation.previewMode = deviation.previewMode === 'compare' ? 'played' : 'compare';
    renderSessionUI();
    syncBoard();
  };
  el('mentorHint').onclick = () => {
    if (closed || completed || deviation || !currentEntry || game.turn() !== selectedColor) return;
    if (hintLevel < 3) {
      hintLevel++;
      hintsUsed++;
    }
    renderSessionUI();
    syncBoard();
  };
  el('mentorRestart').onclick = () => {
    if (currentEntry) startSession(currentEntry, selectedColor);
  };
  el('mentorPlayFromHere').onclick = startContinuationFromLesson;
  el('mentorAiExplain').onclick = requestAiExplanation;

  el('mentorContinuePlay').onclick = startContinuationFromLesson;
  el('mentorRepeatLine').onclick = () => {
    if (currentEntry) startSession(currentEntry, selectedColor);
  };
  el('mentorFlipColor').onclick = () => {
    if (currentEntry) startSession(currentEntry, selectedColor === 'w' ? 'b' : 'w');
  };
  el('mentorNextVariant').onclick = () => {
    if (!currentEntry || !currentResults.length) return showExplorer();
    const pos = currentResults.findIndex(e => e.id === currentEntry.id);
    const nextEntry = currentResults[(pos + 1) % currentResults.length];
    if (nextEntry) startSession(nextEntry, selectedColor);
  };

  // Initial render
  renderNotationControls();
  updateHeaderKpi();
  renderTeachers();
  renderColorToggle();
  renderQuickTopics();
  renderStatusFilters();
  el('mentorVariants').innerHTML = '<div class="mentor-empty">Carregando catálogo de aberturas…</div>';

  catalog = await loadCatalog();
  if (closed) return;

  renderExplorerResults(Boolean(options.query && !options.color));

  if (options.lineId) {
    const found = catalog.find(e => e.id === options.lineId);
    if (found) startSession(found, selectedColor);
  }
}

export function bindTeachersButton() {
  const btn = document.getElementById('teachers');
  if (btn) btn.onclick = () => openMentor();
}

bindTeachersButton();
if (typeof document !== 'undefined' && document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bindTeachersButton, { once: true });
}
