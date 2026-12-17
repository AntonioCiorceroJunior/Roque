import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { best } from './engine.mjs';
import book from './openings.json' with { type: 'json' };
import mentorData from './mentor-data.json' with { type: 'json' };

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
    color: prefs.color === 'b' ? 'b' : 'w'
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

function formatLineSan(entry) {
  if (entry._sanPreview) return entry._sanPreview;
  const chess = new Chess();
  const tokens = [];
  for (let i = 0; i < entry.moves.length; i++) {
    const mv = chess.move(uciToMoveObj(entry.moves[i]));
    if (!mv) break;
    tokens.push((i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : '') + mv.san);
  }
  entry._sanPreview = tokens.join(' ');
  return entry._sanPreview;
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
      _sanPreview: null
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
  const p = teacher.palette;
  const av = teacher.avatar || {};

  let hairSvg = '';
  if (av.hairStyle === 'bun') {
    hairSvg = `
      <circle cx="32" cy="14" r="6" fill="${p.hair}"/>
      <path d="M19 33c0-9.5 5.4-15.5 13-15.5S45 23.5 45 33c-3-4.6-7.2-6.8-13-6.8S22 28.4 19 33z" fill="${p.hair}"/>
    `;
  } else if (av.hairStyle === 'bob') {
    hairSvg = `
      <path d="M18 39c0-13 5.5-21.5 14-21.5S46 26 46 39c-2.5-6-6.2-10-14-10s-11.5 4-14 10z" fill="${p.hair}"/>
      <path d="M19 29c3.5-3.2 8.2-4.6 13-4.6s9.5 1.4 13 4.6" fill="none" stroke="${p.hair}" stroke-width="3"/>
    `;
  } else if (av.hairStyle === 'wave') {
    hairSvg = `
      <path d="M19.5 31.5c.8-9 5.8-14 12.8-14 6.5 0 11.7 5 12.2 14-2.5-3.5-6.2-5.5-11.5-5.5-5.4 0-9.6 1.8-13.5 5.5z" fill="${p.hair}"/>
      <path d="M23 22c3.5-3.5 10-4 15.5-1" fill="none" stroke="${p.accent}" stroke-width="1.3" opacity="0.45" stroke-linecap="round"/>
    `;
  } else {
    hairSvg = `
      <path d="M20 31c.5-8.5 5.2-13.5 12-13.5S43.5 22.5 44 31c-2.8-3.4-6.8-4.8-12-4.8S22.8 27.6 20 31z" fill="${p.hair}"/>
    `;
  }

  const glassesSvg = av.glasses
    ? `<rect x="23.2" y="30.6" width="7" height="5" rx="2.2" fill="none" stroke="${p.trim}" stroke-width="1.6"/>
       <rect x="33.8" y="30.6" width="7" height="5" rx="2.2" fill="none" stroke="${p.trim}" stroke-width="1.6"/>
       <line x1="30.2" y1="33.1" x2="33.8" y2="33.1" stroke="${p.trim}" stroke-width="1.5"/>`
    : '';

  let badgeIcon = '';
  if (av.badge === 'book') {
    badgeIcon = `<path d="M47 48.5h4.5c.8 0 1.5.5 1.5 1.2v4.3h-6zM57 48.5h-4.5c-.8 0-1.5.5-1.5 1.2v4.3h6z" fill="${p.trim}"/>`;
  } else if (av.badge === 'bolt') {
    badgeIcon = `<polygon points="52.5,46.5 48.5,52.5 52,52.5 51,57 55.8,50.8 52.2,50.8" fill="${p.trim}"/>`;
  } else if (av.badge === 'shield') {
    badgeIcon = `<path d="M52 46.8 56.5 48.6v3.4c0 2.5-1.8 4.4-4.5 5.3-2.7-.9-4.5-2.8-4.5-5.3v-3.4z" fill="${p.trim}"/>`;
  } else {
    badgeIcon = `<circle cx="52" cy="52" r="4.5" fill="none" stroke="${p.trim}" stroke-width="1.5"/><polygon points="52,48.6 54.4,52 52,55.4 49.6,52" fill="${p.trim}"/>`;
  }

  return `<svg class="mentor-avatar-svg" viewBox="0 0 64 64" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="${p.bg}" stroke="${p.accent}" stroke-width="2.2"/>
    <circle cx="14" cy="14" r="10" fill="${p.accent}" opacity="0.12"/>
    <circle cx="52" cy="15" r="12" fill="${p.trim}" opacity="0.09"/>
    <path d="M11 60c2.6-10.8 10.4-15.6 21-15.6S50.4 49.2 53 60z" fill="${p.cloth}"/>
    <path d="M25.5 45.2 32 52.2l6.5-7" fill="none" stroke="${p.trim}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="28.5" y="41" width="7" height="6" rx="3" fill="${p.skin}"/>
    <circle cx="32" cy="32.5" r="11.5" fill="${p.skin}"/>
    ${hairSvg}
    <circle cx="27" cy="33" r="1.6" fill="#182024"/>
    <circle cx="37" cy="33" r="1.6" fill="#182024"/>
    ${glassesSvg}
    <path d="M27.8 39.2c1.4 2 7 2 8.4 0" fill="none" stroke="#634231" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="52" cy="52" r="7.2" fill="${p.bg}" stroke="${p.accent}" stroke-width="1.7"/>
    ${badgeIcon}
  </svg>`;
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
        : `Pressiona o centro pela lateral com ${moveObj.san}${centerHits.length ? `, disputando ${centerHits.join(' e ')}` : ''}.`;
    }
    if (['g3', 'b3', 'g6', 'b6'].includes(moveObj.to)) {
      return 'Prepara o fianchetto para ativar o bispo na grande diagonal.';
    }
    if (['c3', 'd3', 'e3', 'c6', 'd6', 'e6'].includes(moveObj.to)) {
      return hideSquares
        ? 'Reforça o centro e prepara o apoio para o desenvolvimento das peças.'
        : `Reforça o centro e apoia a estrutura de peões com ${moveObj.san}.`;
    }
    if (['a6', 'h6', 'a3', 'h3'].includes(moveObj.to)) {
      return hideSquares
        ? 'Lance profilático de peão lateral para controlar invasões ou preparar expansão.'
        : `Controla casas importantes na ala e evita saltos ou cravadas incômodas (${moveObj.san}).`;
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

export function analyzeDeviationOffline(fenBefore, playedMove, expectedMove, openingsBook = book, ply = 0) {
  const afterKey = playedMove.after.split(' ').slice(0, 4).join(' ');
  const otherOpening = openingsBook[afterKey] || null;
  const threat = findImmediateThreats(playedMove.after);

  // Check if threat existed BEFORE playedMove (missed defense) vs newly created
  const priorThreat = findImmediateThreats(fenBefore);
  const expectedPurpose = explainMovePurpose(fenBefore, expectedMove, false);

  const notes = [];
  let verdict = 'alternative'; // 'book' | 'alternative' | 'imprecision' | 'blunder'
  let headline = 'Alternativa fora desta linha';
  let primaryReason = '';

  if (threat && threat.kind === 'mate') {
    verdict = 'blunder';
    headline = 'Perigo: xeque-mate permitido';
    primaryReason = threat.summary;
  } else if (threat && (threat.kind === 'hanging' || threat.kind === 'material')) {
    const movedIntoTrouble = threat.reply.to === playedMove.to;
    const victimLabel = pieceLabel(threat.victim);
    if (movedIntoTrouble && threat.hanging) {
      primaryReason = `Seu ${PIECE_META[playedMove.piece].name} em ${playedMove.to} ficou pendurado sem defesa: o adversário captura de graça com ${threat.reply.san} (${threat.reply.from} → ${threat.reply.to}).`;
    } else if (movedIntoTrouble) {
      primaryReason = `Em ${playedMove.to}, ${victimLabel} pode ser capturado por uma peça de menor valor (${threat.reply.san}), gerando perda de material.`;
    } else if (threat.hanging) {
      primaryReason = `${playedMove.san} deixou ${victimLabel} em ${threat.reply.to} sem proteção — o adversário pode capturar com ${threat.reply.san}.`;
    } else {
      primaryReason = `${playedMove.san} permite ${threat.reply.san}, ganhando material sobre ${victimLabel} em ${threat.reply.to}.`;
    }
    verdict = threat.netLoss >= 2 ? 'blunder' : 'imprecision';
    headline = threat.hanging ? 'Atenção: peça pendurada' : 'Atenção: perda de material';
  } else if (otherOpening) {
    verdict = 'book';
    headline = 'Outra variante da teoria';
    primaryReason = `${playedMove.san} é um lance válido e entra em "${otherOpening}", mas foge da sequência que estamos praticando agora.`;
  } else {
    // Positional heuristics (never falsely call solid moves a blunder!)
    const posBefore = new Chess(fenBefore);
    const homeRank = playedMove.color === 'w' ? 1 : 8;
    const pawnRank = playedMove.color === 'w' ? '2' : '7';

    if (playedMove.piece === 'p' && ((playedMove.color === 'w' && ['f3', 'g4'].includes(playedMove.to)) || (playedMove.color === 'b' && ['f6', 'g5'].includes(playedMove.to))) && ply < 8) {
      verdict = 'imprecision';
      headline = 'Atenção à segurança do rei';
      primaryReason = `${playedMove.san} enfraquece a diagonal do seu rei muito cedo na abertura.`;
    } else if (playedMove.piece === 'q' && ply < 8 && !playedMove.captured) {
      verdict = 'imprecision';
      headline = 'Dama exposta cedo demais';
      primaryReason = `Sair com a dama em ${playedMove.to} tão cedo pode dar tempos ao adversário atacando-a enquanto desenvolve as próprias peças.`;
    } else if (playedMove.piece === 'n' && ['a3', 'h3', 'a6', 'h6'].includes(playedMove.to)) {
      verdict = 'imprecision';
      headline = 'Cavalo na borda do tabuleiro';
      primaryReason = `O cavalo em ${playedMove.to} controla menos casas centrais do que em casas naturais como c3/f3 ou c6/f6.`;
    } else if ((playedMove.piece === 'b' || playedMove.piece === 'n') && ['d3', 'e3', 'd6', 'e6'].includes(playedMove.to)) {
      const blockedFile = playedMove.to[0];
      const blockedPawn = posBefore.get(blockedFile + pawnRank);
      if (blockedPawn && blockedPawn.type === 'p' && blockedPawn.color === playedMove.color) {
        notes.push(`Esse posicionamento em ${playedMove.to} pode travar o avanço do peão de ${blockedFile}${pawnRank}.`);
      }
      primaryReason = `${playedMove.san} é uma alternativa possível, mas diverge do plano desta linha.`;
    } else if (playedMove.piece === 'p' && ['a', 'h'].includes(playedMove.to[0]) && ply < 6 && !EXTENDED_CENTER.has(playedMove.to)) {
      verdict = 'imprecision';
      headline = 'Lance lento na abertura';
      primaryReason = `Mover peões da borda (${playedMove.san}) tão cedo atrasa o desenvolvimento das peças centrais e o roque.`;
    } else if (threat && threat.kind === 'check') {
      verdict = 'imprecision';
      headline = 'Permite xeque incômodo';
      primaryReason = threat.summary;
    } else {
      verdict = 'alternative';
      headline = 'Alternativa jogável fora desta linha';
      primaryReason = `${playedMove.san} não perde peça de imediato e pode ser jogável em outra abordagem, mas não segue o plano desta variante.`;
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
    expectedReason: `Nesta variante, a linha segue com ${expectedMove.san} (${expectedMove.from} → ${expectedMove.to}): ${expectedPurpose}`,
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

function buildProgressiveHint(fenBefore, expectedMove, level) {
  const actor = pieceLabel(expectedMove.piece);
  const concept = explainMovePurpose(fenBefore, expectedMove, true);

  if (level === 1) {
    return {
      level: 1,
      title: 'Dica 1 de 3 · Ideia do lance',
      text: concept,
      shapes: []
    };
  }
  if (level === 2) {
    return {
      level: 2,
      title: 'Dica 2 de 3 · Qual peça mover',
      text: `Observe ${actor} em ${expectedMove.from}. ${concept}`,
      shapes: [{ orig: expectedMove.from, brush: 'yellow' }]
    };
  }
  return {
    level: 3,
    title: 'Dica 3 de 3 · Lance completo',
    text: `Jogue ${expectedMove.san} (${expectedMove.from} → ${expectedMove.to}). ${explainMovePurpose(fenBefore, expectedMove, false)}`,
    shapes: [{ orig: expectedMove.from, dest: expectedMove.to, brush: 'green' }]
  };
}

function describeOpponentReply(moveObj) {
  const actor = pieceLabel(moveObj.piece);
  if (moveObj.san === 'O-O' || moveObj.san === 'O-O-O') {
    return `O adversário fez o roque (${moveObj.san}) para proteger o rei. Sua vez!`;
  }
  if (moveObj.captured) {
    return `O adversário jogou ${moveObj.san}, capturando em ${moveObj.to}. Como você responde nesta variante?`;
  }
  return `O adversário respondeu com ${moveObj.san} (${actor} para ${moveObj.to}). Sua vez de continuar a linha!`;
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
  let statusFilter = 'all';
  let queryText = options.query || '';
  let visibleLimit = 30;
  let view = 'explorer'; // 'explorer' | 'session'
  let catalog = [];
  let closed = false;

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
  let lastNotice = '';

  const getTeacher = () => mentorData.teachers.find(t => t.id === selectedTeacherId) || mentorData.teachers[0];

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

  function cleanup() {
    if (closed) return;
    closed = true;
    clearTimersAndBoard();
    window.removeEventListener('keydown', onKeyDown);
    if (activeCleanup === cleanup) activeCleanup = null;
  }

  function onKeyDown(e) {
    if (closed || !modal.open) return;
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
    <div id="mentorApp" class="mentor-app">
      <div class="mentor-topbar">
        <div class="mentor-brand">
          <div id="mentorTopAvatar" class="mentor-top-avatar"></div>
          <div class="mentor-brand-copy">
            <span class="eyebrow">Professores com IA · Offline + Ollama opcional</span>
            <h2>Treino Guiado de Aberturas e Defesas</h2>
          </div>
        </div>
        <div id="mentorProgressKpi" class="mentor-kpi"></div>
      </div>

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
            <button type="button" id="mentorRepeatLine" class="primary">Repetir linha</button>
            <button type="button" id="mentorFlipColor">Inverter cor</button>
            <button type="button" id="mentorNextVariant">Próxima variante</button>
          </div>

          <div id="mentorAiBox" class="mentor-ai-box" hidden></div>

          <div class="mentor-action-bar">
            <button type="button" id="mentorHint">Dica (1/3)</button>
            <button type="button" id="mentorRestart">Reiniciar</button>
            <button type="button" id="mentorAiExplain" title="Explicação opcional com IA local via Ollama">Explicar com IA</button>
          </div>
        </div>
      </div>
    </div>
  `;

  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;

  const el = id => document.getElementById(id);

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
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mentor-variant-card' + (prog?.completed ? ' is-done' : '');
      card.dataset.lineId = entry.id;
      card.dataset.eco = entry.eco;
      card.setAttribute('role', 'listitem');
      card.innerHTML = `
        <div class="mentor-v-top">
          <span class="mentor-eco-badge">${esc(entry.eco || 'ECO')}</span>
          <span class="mentor-diff-tag diff-${entry.difficulty}">${diffLabel}</span>
          ${badgeHtml}
        </div>
        <strong class="mentor-v-title">${esc(entry.family)}</strong>
        <span class="mentor-v-sub">${esc(entry.variant)}</span>
        <code class="mentor-v-moves">${esc(formatLineSan(entry))}</code>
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
    clearTimersAndBoard();
    view = 'explorer';
    el('mentorExplorer').hidden = false;
    el('mentorSession').hidden = true;
    updateHeaderKpi();
    renderExplorerResults();
  }

  function startSession(entry, color = selectedColor) {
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
    lastNotice = getTeacher().voice.sessionIntro;

    saveLineProgress(entry, selectedColor, {
      step: 0,
      totalSteps: playerTotal,
      completed: false,
      bumpAttempt: true,
      teacherId: selectedTeacherId
    });
    updateHeaderKpi();

    el('mentorExplorer').hidden = true;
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
          shapes = buildProgressiveHint(game.fen(), exp, hintLevel).shapes;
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
      const prefix = i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : '';
      if (i < hist.length) {
        parts.push(`<span class="trail-done">${prefix}${esc(hist[i].san)}</span>`);
      } else if (i === ply) {
        parts.push(`<span class="trail-now">${prefix}?</span>`);
      } else {
        parts.push(`<span class="trail-todo">${prefix}•</span>`);
      }
    }
    box.innerHTML = parts.join(' ');
  }

  function renderSessionUI() {
    if (closed || !currentEntry) return;
    const teacher = getTeacher();
    const prog = readMentorProgress()[progressKey(currentEntry.id, selectedColor)];
    const pct = playerTotal ? Math.round((playerStep / playerTotal) * 100) : 100;

    el('mentorStepLabel').textContent = completed
      ? `Linha concluída · ${playerTotal}/${playerTotal} lances`
      : `Seu progresso: ${playerStep} de ${playerTotal} ${playerTotal === 1 ? 'lance' : 'lances'}`;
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

    const fb = el('mentorFeedback');
    const devTools = el('mentorDeviationTools');
    const completeTools = el('mentorCompleteTools');

    if (completed) {
      fb.className = 'mentor-feedback tone-success';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill success">✓ Linha concluída</span>
          <small>${mistakes === 0 && hintsUsed === 0 ? 'Sem desvios nem dicas!' : `${mistakes} ${mistakes === 1 ? 'desvio' : 'desvios'} · ${hintsUsed} ${hintsUsed === 1 ? 'dica' : 'dicas'}`}</small>
        </div>
        <p>${esc(teacher.voice.complete)}</p>
        <p class="mentor-fb-sub">Linha completa: <code>${esc(formatLineSan(currentEntry))}</code></p>
      `;
      devTools.hidden = true;
      completeTools.hidden = false;
    } else if (deviation) {
      const { offline, engineEval, playedMove, expectedMove } = deviation;
      let effectiveVerdict = offline.verdict;
      let effectiveHeadline = offline.headline;
      let engineDetail = '';
      let refutationText = '';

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
          refutationText = `Resposta principal do adversário (Stockfish): ${r.san} (${r.from} → ${r.to})${cap}.`;
        }
      } else if (offline.threatReply) {
        const r = offline.threatReply;
        refutationText = `Ameaça imediata: ${r.san} (${r.from} → ${r.to}).`;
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

      const refHtml = refutationText
        ? `<div class="mentor-threat-box"><strong>Continuação / Ameaça:</strong> ${esc(refutationText)}${engineDetail ? ` <em>(${esc(engineDetail)})</em>` : ''}</div>`
        : (engineDetail ? `<div class="mentor-threat-box"><strong>Avaliação:</strong> ${esc(engineDetail)}</div>` : '');

      const pendingEngine = !engineEval && deviation.enginePending
        ? `<small class="mentor-eval-pending">Refinando avaliação tática com Stockfish…</small>`
        : '';

      fb.className = `mentor-feedback ${toneClass}`;
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill ${pillClass}">${esc(effectiveHeadline)}</span>
          <small>Você jogou ${esc(playedMove.san)}</small>
        </div>
        <p class="mentor-fb-voice">${esc(teacherComment)}</p>
        <p><strong>Por quê:</strong> ${esc(offline.primaryReason)}</p>
        ${refHtml}
        ${notesHtml}
        <p class="mentor-fb-expected">${esc(offline.expectedReason)}</p>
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
      const hint = buildProgressiveHint(game.fen(), exp, hintLevel);
      fb.className = 'mentor-feedback tone-hint';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill hint">${esc(hint.title)}</span>
          <small>${selectedColor === 'w' ? 'Brancas' : 'Pretas'} jogam</small>
        </div>
        <p>${esc(hint.text)}</p>
      `;
      devTools.hidden = true;
      completeTools.hidden = true;
    } else {
      const waitingOpp = game.turn() !== selectedColor;
      fb.className = 'mentor-feedback tone-neutral';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill neutral">${waitingOpp ? 'Adversário jogando…' : `Sua vez (${selectedColor === 'w' ? 'Brancas' : 'Pretas'})`}</span>
          <small>${esc(currentEntry.eco)}</small>
        </div>
        <p>${esc(lastNotice)}</p>
      `;
      devTools.hidden = true;
      completeTools.hidden = true;
    }

    // Hint button label & disabled state
    const hintBtn = el('mentorHint');
    const nextHint = Math.min(3, hintLevel + 1);
    hintBtn.textContent = hintLevel >= 3 ? 'Seta visível (3/3)' : `Dica (${nextHint}/3)`;
    hintBtn.disabled = completed || Boolean(deviation) || game.turn() !== selectedColor;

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
      ply++;
      hintLevel = 0;
      lastNotice = describeOpponentReply(moved);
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
      lastNotice = `${praise} ${moved.san}: ${explainMovePurpose(fenBefore, moved, false)}`;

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
    const offline = analyzeDeviationOffline(fenBefore, playedMove, expectedMove, book, ply);
    const myAnalysisToken = ++analysisToken;
    const engineCanRun = isEngineSafeForMentor();

    deviation = {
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
    lastNotice = 'Posição restaurada! Tente novamente o lance da linha (ou use a Dica gradual).';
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
  el('mentorAiExplain').onclick = requestAiExplanation;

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
