import {
  analyzeMoveTactics,
  getFen4,
  isMateInOneMove,
  legalMovesMap,
  moveStyleFeatures,
  moveToUci,
  safeHeuristicMove
} from './strength-tactics.mjs';

export const MIN_MAIA_ELO = 600;
export const MAX_MAIA_ELO = 2600;
const MAX_ALLOWED_STYLE_BONUS = 1.32;
const MIN_EFFECTIVE_TEMP = 0.62;
const MAX_EFFECTIVE_TEMP = 1.15;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function clampMaiaElo(elo, fallback = 1100) {
  const n = Number(elo);
  const safe = Number.isFinite(n) && n > 0 ? n : fallback;
  return Math.round(clamp(safe, MIN_MAIA_ELO, MAX_MAIA_ELO));
}

export function inspectProfile(profile) {
  const arr = Array.isArray(profile) ? profile : ['Bot', 800, 4, 8, 0];
  const [name = 'Bot', rawElo = 800, rawSkill = 5, rawDepth = 8, , rawStyle = 0, rawTemp = 1, rawMeta = null] = arr;
  const meta = rawMeta && typeof rawMeta === 'object' ? rawMeta : null;
  const id = meta?.id ? String(meta.id).toLowerCase() : '';
  const kind = meta?.kind === 'legend'
    ? 'legend'
    : meta?.kind === 'engine'
      ? 'engine'
      : arr.length > 5
        ? 'maia'
        : 'stockfish';

  return {
    name: String(name || 'Bot'),
    elo: Number.isFinite(Number(rawElo)) ? Number(rawElo) : 800,
    skill: Number.isFinite(Number(rawSkill)) ? Number(rawSkill) : 5,
    depth: Number.isFinite(Number(rawDepth)) ? Number(rawDepth) : 8,
    style: Number.isInteger(rawStyle) && rawStyle >= 0 && rawStyle <= 4 ? rawStyle : 0,
    rawTemperature: Number.isFinite(Number(rawTemp)) ? Number(rawTemp) : 1,
    meta,
    id,
    kind,
    simulated: kind === 'legend',
    fictional: Boolean(meta?.fictional)
  };
}

// Assinaturas estilísticas individuais (sempre limitadas por cal.maxStyleBonus e cal.styleLossCapCp)
const LEGEND_STYLE_TRAITS = {
  fischer:      { center: 0.45, develop: 0.35, check: 0.35, kingAttack: 0.35, goodCapture: 0.25, avoidQueenTrade: 0.15 },
  carlsen:      { center: 0.40, rookFile: 0.35, develop: 0.25, castle: 0.25, goodCapture: 0.20, queenTrade: 0.15 },
  nakamura:     { check: 0.45, kingAttack: 0.40, goodCapture: 0.35, center: 0.25, avoidQueenTrade: 0.20 },
  ding:         { center: 0.45, castle: 0.35, develop: 0.35, rookFile: 0.30 },
  firouzja:     { kingAttack: 0.50, check: 0.40, pawnPush: 0.30, avoidQueenTrade: 0.25 },
  mvl:          { goodCapture: 0.45, kingAttack: 0.40, center: 0.30, avoidQueenTrade: 0.25 },
  kasparov:     { kingAttack: 0.50, check: 0.45, center: 0.35, pawnPush: 0.30, avoidQueenTrade: 0.25 },
  karpov:       { center: 0.50, rookFile: 0.35, castle: 0.35, develop: 0.30, queenTrade: 0.20 },
  tal:          { kingAttack: 0.55, check: 0.50, goodCapture: 0.35, avoidQueenTrade: 0.35 },
  kramnik:      { center: 0.45, castle: 0.40, rookFile: 0.35, queenTrade: 0.25 },
  nepo:         { kingAttack: 0.45, check: 0.45, goodCapture: 0.30, pawnPush: 0.25 },
  anand:        { develop: 0.40, center: 0.40, goodCapture: 0.30, kingAttack: 0.25 },
  gukesh:       { center: 0.45, kingAttack: 0.35, goodCapture: 0.30, pawnPush: 0.25 },
  prag:         { develop: 0.45, castle: 0.40, center: 0.35, rookFile: 0.25 },
  arjun:        { goodCapture: 0.45, kingAttack: 0.45, pawnPush: 0.30, avoidQueenTrade: 0.25 },
  oro:          { develop: 0.45, center: 0.35, kingAttack: 0.35, goodCapture: 0.25 },
  supi:         { goodCapture: 0.45, kingAttack: 0.45, check: 0.35, avoidQueenTrade: 0.25 },
  krikor:       { develop: 0.45, castle: 0.35, center: 0.40, rookFile: 0.25 },
  capablanca:   { center: 0.40, develop: 0.35, castle: 0.35, queenTrade: 0.35, rookFile: 0.35 },
  polgar:       { kingAttack: 0.55, check: 0.45, goodCapture: 0.35, avoidQueenTrade: 0.30 },
  morphy:       { develop: 0.55, castle: 0.40, kingAttack: 0.45, check: 0.35, rookFile: 0.30 },
  napoleon:     { check: 0.55, kingAttack: 0.50, goodCapture: 0.35, pawnPush: 0.30, avoidQueenTrade: 0.20 },
  abdusattorov: { goodCapture: 0.40, center: 0.35, kingAttack: 0.35, rookFile: 0.25 },
  keymer:       { center: 0.45, castle: 0.35, develop: 0.35, rookFile: 0.30 },
  caruana:      { center: 0.45, develop: 0.35, goodCapture: 0.30, rookFile: 0.30 },
  bacrot:       { castle: 0.40, center: 0.40, develop: 0.35, queenTrade: 0.20 }
};

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export function calibrationForProfile(info) {
  const master = info.kind === 'legend' && info.elo >= 2400;
  const elo = clamp(info.elo || 800, 300, master ? 2900 : 2600);
  const elite = master ? (elo - 2400) / 500 : 0;
  // Progresso normalizado 0 (300) -> 1 (2200)
  const p = clamp((elo - 300) / 1900, 0, 1);

  let maxLossCp;
  if (elo <= 450) maxLossCp = Math.round(lerp(220, 195, (elo - 300) / 150));
  else if (elo <= 650) maxLossCp = Math.round(lerp(195, 165, (elo - 450) / 200));
  else if (elo <= 880) maxLossCp = Math.round(lerp(165, 130, (elo - 650) / 230));
  else if (elo <= 1250) maxLossCp = Math.round(lerp(130, 82, (elo - 880) / 370));
  else if (elo <= 1650) maxLossCp = Math.round(lerp(82, 48, (elo - 1250) / 400));
  else if (elo <= 2050) maxLossCp = Math.round(lerp(48, 26, (elo - 1650) / 400));
  else if (master) maxLossCp = Math.round(lerp(17, 5, elite));
  else maxLossCp = Math.round(lerp(26, 18, (elo - 2050) / 350));

  const softScaleCp = Math.round(lerp(110, 16, Math.pow(p, 0.85)));
  const freeToleranceCp = Math.round(lerp(34, 4, p));

  // Alvo suave de imperfeição apenas para bots Stockfish mais fracos (para não ficarem invencíveis)
  const targetLossCp = info.kind === 'stockfish' && elo < 1250
    ? Math.round(lerp(56, 8, clamp((elo - 400) / 850, 0, 1)))
    : 0;

  const baseTemp = lerp(1.12, 0.68, p);
  const rawTempInfluence = info.kind === 'maia' ? clamp(info.rawTemperature, 0.72, 1.15) : baseTemp;
  const effectiveTemp = Number(clamp(baseTemp * 0.65 + rawTempInfluence * 0.35, MIN_EFFECTIVE_TEMP, MAX_EFFECTIVE_TEMP).toFixed(3));

  const maxStyleBonus = Number(clamp(
    info.kind === 'legend' ? 1.28 : lerp(1.22, 1.30, Math.sin(p * Math.PI * 0.85)),
    1.15,
    MAX_ALLOWED_STYLE_BONUS
  ).toFixed(3));

  const styleLossCapCp = Math.round(Math.min(maxLossCp * 0.48, lerp(65, 18, p)));
  const styleBookMaxLoss = master ? maxLossCp : Math.round(clamp(maxLossCp * 0.85, 32, 115));

  const searchDepth = info.kind === 'legend'
    ? Math.round(clamp(info.depth || lerp(8, 12, p), 7, master ? 17 : 12))
    : Math.round(clamp(lerp(7, 12, p), 7, 12));

  const multipv = master ? 4 : elo < 1100 ? 10 : elo < 1800 ? 8 : 7;
  const movetime = Math.round(master ? lerp(800, 1900, elite) : lerp(340, 680, p));

  return {
    elo,
    maxLossCp,
    softScaleCp,
    freeToleranceCp,
    targetLossCp,
    effectiveTemp,
    maxStyleBonus,
    styleLossCapCp,
    styleBookMaxLoss,
    takeMateIn1Prob: elo >= 650 ? 1 : lerp(0.88, 0.98, clamp((elo - 300) / 350, 0, 1)),
    guardQueen: true,
    guardRook: true,
    queenLossThreshold: 180,
    rookLossThreshold: elo < 550 ? 220 : 160,
    searchDepth,
    extraDepth: Math.max(6, Math.min(9, searchDepth - 2)),
    multipv,
    movetime,
    extraMovetime: Math.round(lerp(190, 300, p)),
    maxBestStockfishPenalty: elo <= 500 ? 0.42 : elo <= 900 ? 0.60 : 1.0
  };
}

export function pickWeighted(items, rng = Math.random) {
  if (!items.length) return null;
  let total = 0;
  for (const item of items) {
    if (item.weight > 0 && Number.isFinite(item.weight)) total += item.weight;
  }
  if (total <= 0) return items[0];
  const raw = typeof rng === 'function' ? rng() : Math.random();
  const target = clamp(Number.isFinite(raw) ? raw : 0, 0, 0.999999999) * total;
  let acc = 0;
  for (const item of items) {
    if (!(item.weight > 0) || !Number.isFinite(item.weight)) continue;
    acc += item.weight;
    if (target < acc) return item;
  }
  return items[items.length - 1];
}

export function styleBonusForMove(info, features, cal) {
  if (!features) return 1;

  if (info.kind === 'legend' && LEGEND_STYLE_TRAITS[info.id]) {
    const traits = LEGEND_STYLE_TRAITS[info.id];
    let score = 0;
    if (traits.check && features.isCheck) score += traits.check;
    if (traits.goodCapture && features.isGoodCapture) score += traits.goodCapture;
    if (traits.center && features.isCenter) score += traits.center;
    else if (traits.center && features.isExtendedCenter) score += traits.center * 0.35;
    if (traits.develop && features.isDevelop) score += traits.develop;
    if (traits.castle && features.isCastle) score += traits.castle;
    if (traits.kingAttack && features.isKingAttack) score += traits.kingAttack;
    if (traits.rookFile && features.isRookFile) score += traits.rookFile;
    if (traits.pawnPush && features.isPawnPush) score += traits.pawnPush;
    if (traits.queenTrade && features.isQueenTrade) score += traits.queenTrade;
    if (traits.avoidQueenTrade && features.isQueenTrade) score -= traits.avoidQueenTrade;

    const normalized = clamp(score, -0.25, 1);
    const maxDelta = cal.maxStyleBonus - 1;
    return clamp(1 + normalized * maxDelta, 0.92, cal.maxStyleBonus);
  }

  const matched = [
    false,
    features.isCheck,
    features.isGoodCapture,
    features.isCenter || features.isExtendedCenter * 0.4,
    features.isDevelop
  ][info.style];

  if (!matched) return 1;
  const strength = matched === true ? 1 : Number(matched) || 0;
  return clamp(1 + (cal.maxStyleBonus - 1) * strength, 1, cal.maxStyleBonus);
}

export function lookupPlayersBook(game, id, playersBook, rng = Math.random) {
  if (!id || !playersBook || typeof playersBook !== 'object') return null;
  const entry = playersBook[id];
  if (!entry || !entry.positions || typeof entry.positions !== 'object') return null;

  const fen4 = getFen4(game);
  const posMoves = entry.positions[fen4];
  if (!posMoves || typeof posMoves !== 'object') return null;

  const legal = legalMovesMap(game);
  const fen = game.fen();
  const candidates = [];

  for (const [rawUci, rawCount] of Object.entries(posMoves)) {
    const uci = String(rawUci || '').trim().toLowerCase();
    const count = Number(rawCount);
    const moveObj = legal.get(uci);
    if (!moveObj || !Number.isFinite(count) || count <= 0) continue;
    const tactics = analyzeMoveTactics(fen, moveObj);
    candidates.push({ uci, count, weight: count, tactics });
  }

  if (!candidates.length) return null;

  // Se houver mate em 1 no livro, joga imediatamente
  const mateCand = candidates.find(c => c.tactics.deliversMateIn1);
  if (mateCand) {
    const total = candidates.reduce((s, c) => s + c.count, 0);
    return {
      move: mateCand.uci,
      count: mateCand.count,
      total,
      source: entry.source || 'Partidas históricas',
      games: Number(entry.games) || 0,
      candidates
    };
  }

  const safe = candidates.filter(c => !c.tactics.allowsMateIn1);
  const pool = safe.length ? safe : candidates;
  const total = pool.reduce((s, c) => s + c.count, 0);
  const chosen = pickWeighted(pool, rng);
  if (!chosen) return null;

  return {
    move: chosen.uci,
    count: chosen.count,
    total,
    source: entry.source || 'Partidas históricas',
    games: Number(entry.games) || 0,
    candidates: pool
  };
}

function getSafeStyleCandidates(styleCandidatesFn, id, game, legalMap) {
  if (typeof styleCandidatesFn !== 'function' || !id) return [];
  try {
    const raw = styleCandidatesFn(id, game);
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const valid = [];
    for (const item of raw) {
      const uci = moveToUci(item);
      if (!uci || seen.has(uci) || !legalMap.has(uci)) continue;
      seen.add(uci);
      valid.push(uci);
    }
    return valid;
  } catch {
    return [];
  }
}

function isHangingQueenWithoutComp(tactics, loss, cal) {
  if (!tactics?.hangsQueen) return false;
  if (loss == null) return true;
  return loss >= cal.queenLossThreshold;
}

function isHangingRookWithoutComp(tactics, loss, cal) {
  if (!tactics?.hangsRook) return false;
  if (loss == null) return true;
  return loss >= cal.rookLossThreshold;
}

export function selectFromCandidates(game, info, cal, analysisResult, {
  maiaProbs = null,
  styleBookMoves = [],
  rng = Math.random
} = {}) {
  const fen = game.fen();
  const legal = legalMovesMap(game);
  const styleBookIndex = new Map(styleBookMoves.map((u, i) => [u, i]));

  const items = [];
  const seen = new Set();

  const bestCp = analysisResult?.bestCp ?? 0;

  // Reúne candidatos avaliados pelo MultiPV real na raiz
  if (analysisResult?.candidates?.length) {
    for (const c of analysisResult.candidates) {
      const moveObj = legal.get(c.move);
      if (!moveObj || seen.has(c.move)) continue;
      seen.add(c.move);
      const tactics = analyzeMoveTactics(fen, moveObj);
      const features = moveStyleFeatures(game, moveObj, tactics);
      const loss = Math.max(0, bestCp - c.cp);
      items.push({
        uci: c.move,
        moveObj,
        cp: c.cp,
        mate: c.mate,
        loss,
        maiaProb: maiaProbs ? (maiaProbs.get(c.move) || 0) : null,
        styleBookRank: styleBookIndex.has(c.move) ? styleBookIndex.get(c.move) : -1,
        tactics,
        features
      });
    }
  }

  // Caso especial: se análise MultiPV não estava disponível mas Maia-3 retornou probabilidades
  if (!items.length && maiaProbs && maiaProbs.size > 0) {
    const entries = [...maiaProbs.entries()]
      .filter(([u, p]) => legal.has(u) && p > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    for (const [uci, prob] of entries) {
      const moveObj = legal.get(uci);
      const tactics = analyzeMoveTactics(fen, moveObj);
      const features = moveStyleFeatures(game, moveObj, tactics);
      items.push({
        uci,
        moveObj,
        cp: -tactics.netMaterialLoss,
        mate: tactics.deliversMateIn1 ? 1 : tactics.allowsMateIn1 ? -1 : null,
        loss: tactics.netMaterialLoss,
        maiaProb: prob,
        styleBookRank: styleBookIndex.has(uci) ? styleBookIndex.get(uci) : -1,
        tactics,
        features
      });
    }
  }

  if (!items.length) return null;

  // 1. Mate em 1 disponível (inclusive checagem direta nos lances legais em modo degradado)
  const mateMoves = items.filter(it => it.tactics.deliversMateIn1 || it.mate === 1);
  let directMateUci = mateMoves[0]?.uci || '';
  if (!directMateUci) {
    for (const [uci, mv] of legal.entries()) {
      if (isMateInOneMove(mv)) {
        directMateUci = uci;
        break;
      }
    }
  }
  if (directMateUci) {
    const roll = typeof rng === 'function' ? rng() : Math.random();
    if (cal.takeMateIn1Prob >= 1 || roll < cal.takeMateIn1Prob) {
      return {
        move: directMateUci,
        usedStyleBook: styleBookIndex.has(directMateUci),
        loss: 0,
        candidatesCount: items.length
      };
    }
  }

  // 2. Filtro rígido contra mate em 1 evitável
  const noMateAllowed = items.filter(it => !it.tactics.allowsMateIn1 && it.mate !== -1);
  let pool = noMateAllowed.length ? noMateAllowed : items;

  // 3. Filtro contra pendurar dama sem compensação
  if (cal.guardQueen) {
    const noQueenHang = pool.filter(it => !isHangingQueenWithoutComp(it.tactics, it.loss, cal));
    if (noQueenHang.length) pool = noQueenHang;
  }

  // 4. Filtro contra pendurar torre sem compensação
  if (cal.guardRook) {
    const noRookHang = pool.filter(it => !isHangingRookWithoutComp(it.tactics, it.loss, cal));
    if (noRookHang.length) pool = noRookHang;
  }

  // Se existe lista de repertório de estilo (styleCandidates) para lendas, tenta priorizar candidatos seguros dela
  if (info.kind === 'legend' && styleBookMoves.length > 0) {
    const safeStyleBook = pool.filter(it => it.styleBookRank >= 0 && it.loss <= cal.styleBookMaxLoss);
    if (safeStyleBook.length > 0) {
      const weightedStyleBook = safeStyleBook.map(it => {
        const rankFactor = 1 / (1 + it.styleBookRank * 0.28);
        const lossFactor = Math.exp(-Math.max(0, it.loss - cal.freeToleranceCp) / Math.max(22, cal.softScaleCp));
        const styleFactor = it.loss <= cal.styleLossCapCp ? styleBonusForMove(info, it.features, cal) : 1;
        return { ...it, weight: rankFactor * lossFactor * styleFactor };
      });
      const picked = pickWeighted(weightedStyleBook, rng);
      if (picked) {
        return {
          move: picked.uci,
          usedStyleBook: true,
          loss: picked.loss,
          candidatesCount: safeStyleBook.length
        };
      }
    }
  }

  // 5. Filtro de teto de perda graduado por ELO (mantendo sempre o melhor lance seguro se todos excederem)
  pool.sort((a, b) => a.loss - b.loss || b.cp - a.cp);
  const withinLoss = pool.filter(it => it.loss <= cal.maxLossCp);
  const finalPool = withinLoss.length ? withinLoss : [pool[0]];

  // Detecta se há lance único / captura óbvia de peça pendurada
  const secondLoss = finalPool.length > 1 ? finalPool[1].loss : 999;
  const sharpBestAdvantage = secondLoss >= 240 && finalPool[0].features.isGoodCapture;

  const weighted = finalPool.map((it, idx) => {
    let baseWeight;

    if (maiaProbs && info.kind === 'maia') {
      const p = it.maiaProb || 0;
      // Mistura suave com pequeno piso para candidatos seguros do MultiPV caso Maia tenha ignorado uma defesa forçada
      const effectiveProb = p > 0 ? p : (idx === 0 ? 0.08 : 0.015);
      const prior = Math.pow(effectiveProb, 1 / cal.effectiveTemp);
      const lossPenalty = Math.exp(-Math.max(0, it.loss - cal.freeToleranceCp) / cal.softScaleCp);
      baseWeight = prior * lossPenalty;
    } else if (info.kind === 'stockfish' && cal.targetLossCp > 0 && !sharpBestAdvantage && finalPool.length > 1) {
      // Curva humana calibrada para bots Stockfish iniciantes/casuais (Pingo 400, Luna 800):
      // evita jogar perfeito toda vez sem recorrer a lances aleatórios ou penduras graves.
      const dist = Math.abs(it.loss - cal.targetLossCp);
      baseWeight = Math.exp(-dist / cal.softScaleCp);
      if (idx === 0 && it.loss === 0) {
        baseWeight = Math.max(baseWeight, cal.maxBestStockfishPenalty);
      }
    } else {
      const lossPenalty = Math.exp(-Math.max(0, it.loss - cal.freeToleranceCp) / cal.softScaleCp);
      baseWeight = lossPenalty;
    }

    const canApplyStyle = it.loss <= cal.styleLossCapCp && !it.tactics.hangsMinor && it.tactics.netMaterialLoss <= 100;
    const styleFactor = canApplyStyle ? styleBonusForMove(info, it.features, cal) : 1;

    return {
      ...it,
      weight: Math.max(1e-6, baseWeight * styleFactor)
    };
  });

  const chosen = pickWeighted(weighted, rng);
  if (!chosen) return null;

  return {
    move: chosen.uci,
    usedStyleBook: false,
    loss: chosen.loss,
    candidatesCount: finalPool.length
  };
}

function selectPureMaiaMove(game, maiaMap, rng = Math.random) {
  if (!maiaMap || typeof maiaMap.entries !== 'function') return null;
  const legal = legalMovesMap(game);
  const ranked = [];

  for (const [rawUci, rawProb] of maiaMap.entries()) {
    const uci = String(rawUci || '').trim().toLowerCase();
    const prob = Number(rawProb);
    if (!legal.has(uci) || !Number.isFinite(prob) || prob <= 0) continue;
    ranked.push({ uci, prob });
  }

  if (!ranked.length) return null;
  ranked.sort((a, b) => b.prob - a.prob);

  // Top-p limpo (0.85) preservando a política pura da Maia-3 sem qualquer adulteração de estilo
  const top = [];
  let acc = 0;
  for (const item of ranked) {
    if (top.length > 0 && (acc >= 0.85 || item.prob < 0.02)) break;
    top.push({ uci: item.uci, weight: item.prob });
    acc += item.prob;
  }

  const chosen = pickWeighted(top, rng);
  return chosen ? chosen.uci : ranked[0].uci;
}

function getPriorFens(game) {
  try {
    return game.history({ verbose: true }).slice(-7).map(m => m.before);
  } catch {
    return [];
  }
}

function isAbortError(err) {
  return Boolean(err && (err.name === 'AbortError' || /cancel/i.test(String(err.message || ''))));
}

export async function chooseMove(game, profile, context = {}) {
  const {
    rating = 800,
    predict = null,
    analyzeCandidates = null,
    best = null,
    playersBook = null,
    styleCandidates = null,
    rng = Math.random,
    signal = null
  } = context;

  const legal = legalMovesMap(game);
  if (legal.size === 0) {
    throw new Error('Sem lances legais disponíveis');
  }

  const info = inspectProfile(profile);
  const cal = calibrationForProfile(info);
  const fen = game.fen();

  // Único lance legal: evita custo desnecessário de motor
  if (legal.size === 1) {
    const onlyUci = [...legal.keys()][0];
    return {
      move: onlyUci,
      source: 'forced',
      bookActive: false,
      simulated: info.simulated,
      degraded: false,
      fallback: false
    };
  }

  // 1. Motor Stockfish puro (id: 'stockfish') -> skill 20, profundidade 14
  if (info.kind === 'engine' && info.id === 'stockfish') {
    if (typeof best === 'function') {
      try {
        const mv = await best(fen, 20, 14);
        const uci = moveToUci(mv);
        if (legal.has(uci)) {
          return {
            move: uci,
            source: 'engine-stockfish',
            bookActive: false,
            simulated: false,
            degraded: false,
            fallback: false
          };
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
      }
    }
    const fallbackMove = safeHeuristicMove(game, { style: 0, rng });
    return {
      move: fallbackMove,
      source: 'heuristic-fallback',
      bookActive: false,
      simulated: false,
      degraded: true,
      fallback: true
    };
  }

  // 2. Motor Maia-3 puro (id: 'maia') -> predict da Maia-3 em nível válido sem adulteração de estilo
  if (info.kind === 'engine' && info.id === 'maia') {
    const selfElo = clampMaiaElo(info.elo || 1900, 1900);
    const oppoElo = clampMaiaElo(rating || selfElo, selfElo);
    if (typeof predict === 'function') {
      try {
        const maiaMap = await predict(fen, getPriorFens(game), selfElo, oppoElo);
        if (signal?.aborted) throw Object.assign(new Error('Busca cancelada'), { name: 'AbortError' });
        const pureMove = selectPureMaiaMove(game, maiaMap, rng);
        if (pureMove && legal.has(pureMove)) {
          return {
            move: pureMove,
            source: 'engine-maia',
            bookActive: false,
            simulated: false,
            degraded: false,
            fallback: false
          };
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
      }
    }
    if (typeof best === 'function') {
      try {
        const mv = await best(fen, 12, 9);
        const uci = moveToUci(mv);
        if (legal.has(uci)) {
          return {
            move: uci,
            source: 'engine-fallback',
            bookActive: false,
            simulated: false,
            degraded: true,
            fallback: true
          };
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
      }
    }
    return {
      move: safeHeuristicMove(game, { style: 0, rng }),
      source: 'heuristic-fallback',
      bookActive: false,
      simulated: false,
      degraded: true,
      fallback: true
    };
  }

  // 3. Perfis tipo 'legend' (Mestres históricos e simulações de estilo)
  if (info.kind === 'legend') {
    // 3a. Livro empírico (players-book.json) com pesos por ocorrências legais em fen4
    const bookHit = lookupPlayersBook(game, info.id, playersBook, rng);
    if (bookHit && legal.has(bookHit.move)) {
      return {
        move: bookHit.move,
        source: 'players-book',
        bookActive: true,
        bookSource: bookHit.source,
        bookGames: bookHit.games,
        bookCount: bookHit.count,
        bookTotal: bookHit.total,
        simulated: true,
        degraded: false,
        fallback: false
      };
    }

    // 3b. Ausente no livro empírico -> styleCandidates(id, game)
    const styleMoves = getSafeStyleCandidates(styleCandidates, info.id, game, legal);

    // 3c. Motor forte MultiPV (1 único worker) avaliando raiz + candidatos do repertório de estilo
    if (typeof analyzeCandidates === 'function') {
      try {
        const analysis = await analyzeCandidates(fen, {
          multipv: cal.multipv,
          depth: cal.searchDepth,
          movetime: cal.movetime,
          skill: 20,
          extraMoves: styleMoves.slice(0, 6),
          extraDepth: cal.extraDepth,
          extraMovetime: styleMoves.length ? cal.extraMovetime : 0,
          signal
        });
        const picked = selectFromCandidates(game, info, cal, analysis, {
          styleBookMoves: styleMoves,
          rng
        });
        if (picked && legal.has(picked.move)) {
          return {
            move: picked.move,
            source: picked.usedStyleBook ? 'style-book' : 'legend-engine',
            bookActive: picked.usedStyleBook,
            bookSource: picked.usedStyleBook ? 'Repertório de estilo' : '',
            simulated: true,
            degraded: false,
            fallback: false
          };
        }
      } catch (err) {
        if (isAbortError(err)) throw err;
      }
    }

    // 3d. Fallback seguro para lenda se o motor MultiPV falhar
    if (styleMoves.length > 0) {
      const safeStyle = styleMoves.filter(u => {
        const t = analyzeMoveTactics(fen, legal.get(u));
        return !t.allowsMateIn1 && !t.hangsQueen && !t.hangsRook;
      });
      if (safeStyle.length > 0) {
        return {
          move: safeStyle[0],
          source: 'style-book-fallback',
          bookActive: true,
          bookSource: 'Repertório de estilo',
          simulated: true,
          degraded: true,
          fallback: true
        };
      }
    }

    return {
      move: safeHeuristicMove(game, { style: info.style, rng }),
      source: 'heuristic-fallback',
      bookActive: false,
      simulated: true,
      degraded: true,
      fallback: true
    };
  }

  // 4. Bots humanos Maia-3 (índices 5..52 em rivals.json)
  if (info.kind === 'maia') {
    let maiaMap = null;
    let maiaFailed = false;
    const selfElo = clampMaiaElo(info.elo, 1000);
    const oppoElo = clampMaiaElo(rating || info.elo, selfElo);

    if (typeof predict === 'function') {
      try {
        maiaMap = await predict(fen, getPriorFens(game), selfElo, oppoElo);
        if (signal?.aborted) throw Object.assign(new Error('Busca cancelada'), { name: 'AbortError' });
      } catch (err) {
        if (isAbortError(err)) throw err;
        maiaFailed = true;
      }
    } else {
      maiaFailed = true;
    }

    const topMaiaMoves = [];
    if (maiaMap && typeof maiaMap.entries === 'function') {
      const ranked = [...maiaMap.entries()]
        .filter(([u, p]) => legal.has(u) && p > 0)
        .sort((a, b) => b[1] - a[1]);
      let mass = 0;
      for (const [uci, prob] of ranked) {
        if (topMaiaMoves.length >= 6 || (topMaiaMoves.length >= 3 && mass >= 0.92)) break;
        topMaiaMoves.push(uci);
        mass += prob;
      }
    }

    let analysis = null;
    let engineFailed = false;
    if (typeof analyzeCandidates === 'function') {
      try {
        analysis = await analyzeCandidates(fen, {
          multipv: cal.multipv,
          depth: cal.searchDepth,
          movetime: cal.movetime,
          skill: 20,
          extraMoves: topMaiaMoves,
          extraDepth: cal.extraDepth,
          extraMovetime: topMaiaMoves.length ? cal.extraMovetime : 0,
          signal
        });
      } catch (err) {
        if (isAbortError(err)) throw err;
        engineFailed = true;
      }
    } else {
      engineFailed = true;
    }

    if (analysis || (maiaMap && maiaMap.size > 0)) {
      const effectiveInfo = maiaFailed ? { ...info, kind: 'stockfish' } : info;
      const picked = selectFromCandidates(game, effectiveInfo, cal, analysis, {
        maiaProbs: maiaFailed ? null : maiaMap,
        rng
      });
      if (picked && legal.has(picked.move)) {
        return {
          move: picked.move,
          source: maiaFailed ? 'stockfish-backup' : engineFailed ? 'maia-guarded' : 'maia-multipv',
          bookActive: false,
          simulated: false,
          degraded: maiaFailed || engineFailed,
          fallback: maiaFailed && engineFailed
        };
      }
    }

    return {
      move: safeHeuristicMove(game, { style: info.style, rng }),
      source: 'heuristic-fallback',
      bookActive: false,
      simulated: false,
      degraded: true,
      fallback: true
    };
  }

  // 5. Bots Stockfish originais (índices 0..4: Pingo, Luna, Bento, Iara, Atlas)
  if (typeof analyzeCandidates === 'function') {
    try {
      const analysis = await analyzeCandidates(fen, {
        multipv: cal.multipv,
        depth: cal.searchDepth,
        movetime: cal.movetime,
        skill: 20,
        signal
      });
      const picked = selectFromCandidates(game, info, cal, analysis, { rng });
      if (picked && legal.has(picked.move)) {
        return {
          move: picked.move,
          source: 'stockfish-multipv',
          bookActive: false,
          simulated: false,
          degraded: false,
          fallback: false
        };
      }
    } catch (err) {
      if (isAbortError(err)) throw err;
    }
  }

  if (typeof best === 'function') {
    try {
      const mv = await best(fen, clamp(info.skill, 0, 20), clamp(info.depth, 4, 13));
      const uci = moveToUci(mv);
      if (legal.has(uci)) {
        const t = analyzeMoveTactics(fen, legal.get(uci));
        if (!t.allowsMateIn1 && !t.hangsQueen) {
          return {
            move: uci,
            source: 'stockfish-best-fallback',
            bookActive: false,
            simulated: false,
            degraded: true,
            fallback: true
          };
        }
      }
    } catch (err) {
      if (isAbortError(err)) throw err;
    }
  }

  return {
    move: safeHeuristicMove(game, { style: info.style, rng }),
    source: 'heuristic-fallback',
    bookActive: false,
    simulated: false,
    degraded: true,
    fallback: true
  };
}
