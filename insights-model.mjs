import { grades } from './report.mjs';

export const MIN_SAMPLE_FOR_CONCLUSIONS = 3;

export const PHASE_DEFINITIONS = [
  {
    index: 0,
    key: 'opening',
    label: 'Abertura',
    rangeLabel: 'Lances 1–8 · 8 pares',
    tip: 'Desenvolvimento rápido, disputa do centro e roque seguro.'
  },
  {
    index: 1,
    key: 'middlegame',
    label: 'Meio-jogo',
    rangeLabel: 'Lances 9–30 · 22 pares',
    tip: 'Tática, coordenação de peças e atenção a peças soltas.'
  },
  {
    index: 2,
    key: 'endgame',
    label: 'Final',
    rangeLabel: 'Lance 31 em diante',
    tip: 'Rei ativo, promoção de peões e conversão de vantagens.'
  }
];

export const ERROR_GRADE_KEYS = ['Erro grave', 'Erro', 'Chance perdida', 'Imprecisão'];
export const HIGHLIGHT_GRADE_KEYS = ['Genial', 'Grande lance', 'Melhor lance', 'Excelente', 'Bom', 'Lance de livro'];
export const GRADE_ORDER = Object.keys(grades);

const PERIOD_DAYS = { '7': 7, '30': 30 };
const DAY_MS = 86400000;

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isValidAccuracy(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function isValidPhaseScore(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function isValidScore(value) {
  return value === 1 || value === 0.5 || value === 0;
}

export function hasDetailedInsights(entry) {
  if (!entry || !entry.insights || typeof entry.insights !== 'object') return false;
  const { phases, counts, count } = entry.insights;
  const hasPhase = Array.isArray(phases) && phases.some(isValidPhaseScore);
  const hasCounts = Boolean(
    counts &&
    typeof counts === 'object' &&
    Object.values(counts).some(v => typeof v === 'number' && Number.isFinite(v) && v > 0)
  );
  const hasCount = typeof count === 'number' && Number.isFinite(count) && count > 0;
  return hasPhase || hasCounts || hasCount;
}

export function parseOpening(rawOpening) {
  const raw = String(rawOpening ?? '').trim();
  if (!raw) return null;
  const norm = normalizeText(raw);
  if (norm === 'posicao inicial' || norm === 'initial position') return null;

  const parts = raw.split(/\s*·\s*/).map(s => s.trim()).filter(Boolean);
  let eco = '';
  let nameParts = parts;

  if (parts.length && /^[A-E]\d{2}$/i.test(parts[0])) {
    eco = parts[0].toUpperCase();
    nameParts = parts.slice(1);
  } else {
    const match = raw.match(/\b([A-E]\d{2})\b/i);
    if (match) eco = match[1].toUpperCase();
  }

  const family = nameParts[0] || raw.replace(/^[A-E]\d{2}\s*[:·-]?\s*/i, '').trim() || raw;
  const variant = nameParts.slice(1).join(' · ');
  const key = eco ? `${eco}|${normalizeText(family)}` : `NOECO|${normalizeText(family)}`;
  const mentorQuery = eco || family;

  return {
    raw,
    eco,
    family,
    variant,
    key,
    mentorQuery
  };
}

export function getBotName(bots, botIndex) {
  if (Array.isArray(bots) && Number.isInteger(botIndex) && Array.isArray(bots[botIndex]) && bots[botIndex][0]) {
    return String(bots[botIndex][0]);
  }
  return 'Bot';
}

export function getBotRating(bots, botIndex) {
  if (Array.isArray(bots) && Number.isInteger(botIndex) && Array.isArray(bots[botIndex])) {
    const elo = Number(bots[botIndex][1]);
    if (Number.isFinite(elo)) return elo;
  }
  return null;
}

/**
 * Reconstructs exact ratingBefore / ratingAfter for every entry in historyList
 * (newest first) by walking backwards from currentRating using real deltas.
 * Training games (assisted: true) never alter rating (effectiveDelta = 0).
 */
export function reconstructRatingTimeline(historyList = [], currentRating = 800, bots = []) {
  const list = Array.isArray(historyList) ? historyList : [];
  const safeRating = Number.isFinite(Number(currentRating)) ? Math.round(Number(currentRating)) : 800;

  let cursor = safeRating;
  return list.map((entry, originalIndex) => {
    const safeEntry = entry && typeof entry === 'object' ? entry : {};
    const assisted = Boolean(safeEntry.assisted);
    const rawDelta = Number(safeEntry.delta);
    const hasFiniteDelta = !assisted && Number.isFinite(rawDelta);
    const effectiveDelta = hasFiniteDelta ? rawDelta : 0;

    const ratingAfter = cursor;
    const ratingBefore = cursor - effectiveDelta;
    cursor = ratingBefore;

    return {
      entry: safeEntry,
      originalIndex,
      assisted,
      isRated: !assisted,
      delta: hasFiniteDelta ? rawDelta : null,
      effectiveDelta,
      ratingBefore,
      ratingAfter,
      date: typeof safeEntry.date === 'number' && Number.isFinite(safeEntry.date) ? safeEntry.date : null,
      side: safeEntry.side === 'b' ? 'b' : (safeEntry.side === 'w' ? 'w' : null),
      score: isValidScore(safeEntry.score) ? safeEntry.score : null,
      botName: getBotName(bots, safeEntry.bot),
      botRating: getBotRating(bots, safeEntry.bot),
      opening: parseOpening(safeEntry.opening),
      hasInsights: hasDetailedInsights(safeEntry),
      hasAccuracy: isValidAccuracy(safeEntry.accuracy)
    };
  });
}

export function filterAnnotatedHistory(annotated, { period = 'all', mode = 'all', now = Date.now() } = {}) {
  const safePeriod = period === '7' || period === '30' ? period : 'all';
  const safeMode = mode === 'rated' || mode === 'training' ? mode : 'all';
  const cutoff = PERIOD_DAYS[safePeriod] ? now - PERIOD_DAYS[safePeriod] * DAY_MS : null;

  return annotated.filter(item => {
    if (safeMode === 'rated' && item.assisted) return false;
    if (safeMode === 'training' && !item.assisted) return false;
    if (cutoff !== null) {
      if (item.date === null) return false;
      if (item.date < cutoff) return false;
    }
    return true;
  });
}

function summarizeGroup(items) {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let accuracySum = 0;
  let accuracySample = 0;

  for (const item of items) {
    if (item.score === 1) wins++;
    else if (item.score === 0.5) draws++;
    else if (item.score === 0) losses++;

    if (item.hasAccuracy) {
      accuracySum += item.entry.accuracy;
      accuracySample++;
    }
  }

  const scoredGames = wins + draws + losses;
  const winRate = scoredGames > 0 ? (wins / scoredGames) * 100 : null;
  const scoreRate = scoredGames > 0 ? ((wins + 0.5 * draws) / scoredGames) * 100 : null;
  const avgAccuracy = accuracySample > 0 ? accuracySum / accuracySample : null;

  return {
    total: items.length,
    scoredGames,
    wins,
    draws,
    losses,
    winRate,
    scoreRate,
    avgAccuracy,
    accuracySample,
    lowSample: items.length > 0 && items.length < MIN_SAMPLE_FOR_CONCLUSIONS
  };
}

function buildRatingSeries(filtered, currentRating, mode) {
  const isTrainingOnly = mode === 'training';
  const ratedChrono = filtered.filter(item => item.isRated).slice().reverse();

  if (isTrainingOnly || ratedChrono.length === 0) {
    return {
      currentRating,
      points: [],
      ratedSample: 0,
      startRating: null,
      endRating: null,
      netDelta: null,
      minRating: null,
      maxRating: null,
      peakPoint: null,
      isTrainingOnly
    };
  }

  const first = ratedChrono[0];
  const points = [
    {
      kind: 'start',
      index: 0,
      rating: first.ratingBefore,
      delta: null,
      date: first.date,
      botName: null,
      score: null,
      label: 'Início do recorte'
    }
  ];

  ratedChrono.forEach((item, idx) => {
    points.push({
      kind: 'game',
      index: idx + 1,
      rating: item.ratingAfter,
      delta: item.delta,
      date: item.date,
      botName: item.botName,
      score: item.score,
      side: item.side,
      entry: item.entry
    });
  });

  const ratings = points.map(p => p.rating);
  const minRating = Math.min(...ratings);
  const maxRating = Math.max(...ratings);
  const startRating = points[0].rating;
  const endRating = points[points.length - 1].rating;
  const netDelta = endRating - startRating;

  let peakPoint = null;
  for (const pt of points) {
    if (!peakPoint || pt.rating >= peakPoint.rating) {
      peakPoint = pt;
    }
  }

  return {
    currentRating,
    points,
    ratedSample: ratedChrono.length,
    startRating,
    endRating,
    netDelta,
    minRating,
    maxRating,
    peakPoint,
    isTrainingOnly: false
  };
}

function buildOpeningsStats(filtered) {
  const map = new Map();
  let identifiedGames = 0;
  let unidentifiedGames = 0;

  for (const item of filtered) {
    if (!item.opening || !item.side) {
      unidentifiedGames++;
      continue;
    }
    identifiedGames++;
    const mapKey = `${item.side}::${item.opening.key}`;
    let bucket = map.get(mapKey);
    if (!bucket) {
      bucket = {
        id: mapKey,
        side: item.side,
        eco: item.opening.eco,
        name: item.opening.family,
        mentorQuery: item.opening.mentorQuery,
        variants: new Set(),
        items: [],
        phase0Sum: 0,
        phase0Sample: 0
      };
      map.set(mapKey, bucket);
    }
    if (item.opening.variant) bucket.variants.add(item.opening.variant);
    bucket.items.push(item);

    const p0 = item.entry?.insights?.phases?.[0];
    if (isValidPhaseScore(p0)) {
      bucket.phase0Sum += p0;
      bucket.phase0Sample++;
    }
  }

  const rows = Array.from(map.values()).map(bucket => {
    const stats = summarizeGroup(bucket.items);
    const latest = bucket.items[0] || null; // filtered is newest-first
    return {
      id: bucket.id,
      side: bucket.side,
      eco: bucket.eco,
      name: bucket.name,
      mentorQuery: bucket.mentorQuery,
      variants: Array.from(bucket.variants).slice(0, 3),
      games: stats.total,
      scoredGames: stats.scoredGames,
      wins: stats.wins,
      draws: stats.draws,
      losses: stats.losses,
      winRate: stats.winRate,
      scoreRate: stats.scoreRate,
      avgAccuracy: stats.avgAccuracy,
      accuracySample: stats.accuracySample,
      avgOpeningPhase: bucket.phase0Sample > 0 ? bucket.phase0Sum / bucket.phase0Sample : null,
      openingPhaseSample: bucket.phase0Sample,
      lowSample: stats.total < MIN_SAMPLE_FOR_CONCLUSIONS,
      latestEntry: latest?.entry || null,
      latestDate: latest?.date || null
    };
  });

  rows.sort((a, b) => b.games - a.games || (b.scoreRate ?? -1) - (a.scoreRate ?? -1) || a.name.localeCompare(b.name, 'pt-BR'));

  return {
    rows,
    identifiedGames,
    unidentifiedGames,
    totalUnique: rows.length
  };
}

function buildPhasesStats(filtered) {
  const sums = [0, 0, 0];
  const samples = [0, 0, 0];
  const lowestEntries = [null, null, null];

  for (const item of filtered) {
    const phases = item.entry?.insights?.phases;
    if (!Array.isArray(phases)) continue;
    for (let i = 0; i < 3; i++) {
      const val = phases[i];
      if (!isValidPhaseScore(val)) continue;
      sums[i] += val;
      samples[i]++;
      if (!lowestEntries[i] || val < lowestEntries[i].score) {
        lowestEntries[i] = { score: val, item };
      }
    }
  }

  const list = PHASE_DEFINITIONS.map((def, i) => {
    const sample = samples[i];
    const avg = sample > 0 ? sums[i] / sample : null;
    return {
      ...def,
      sample,
      avg,
      rounded: avg !== null ? Math.round(avg) : null,
      lowSample: sample > 0 && sample < MIN_SAMPLE_FOR_CONCLUSIONS,
      lowestEntry: lowestEntries[i]?.item?.entry || null,
      lowestScore: lowestEntries[i]?.score ?? null
    };
  });

  const reliable = list.filter(p => p.sample >= MIN_SAMPLE_FOR_CONCLUSIONS && p.avg !== null);
  let weakest = null;
  let strongest = null;
  if (reliable.length >= 2) {
    const sorted = [...reliable].sort((a, b) => a.avg - b.avg);
    if (sorted[sorted.length - 1].avg - sorted[0].avg >= 3) {
      weakest = sorted[0];
      strongest = sorted[sorted.length - 1];
    }
  } else if (reliable.length === 1 && reliable[0].avg < 72) {
    weakest = reliable[0];
  }

  return {
    list,
    weakest,
    strongest,
    anyData: samples.some(s => s > 0),
    enoughSampleForComparison: reliable.length >= 2
  };
}

function buildMovePatterns(filtered) {
  const totals = Object.fromEntries(GRADE_ORDER.map(k => [k, 0]));
  let sample = 0;
  let totalMoves = 0;
  let totalMistakes = 0;
  let worstMistakeItem = null;
  let worstMistakeCount = 0;

  for (const item of filtered) {
    const ins = item.entry?.insights;
    if (!ins || typeof ins !== 'object') continue;
    const counts = ins.counts && typeof ins.counts === 'object' ? ins.counts : null;
    if (!counts) continue;

    let gameMovesFromCounts = 0;
    let hasAnyKey = false;
    for (const key of GRADE_ORDER) {
      const val = counts[key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        totals[key] += val;
        gameMovesFromCounts += val;
        hasAnyKey = true;
      }
    }

    const declaredCount = typeof ins.count === 'number' && Number.isFinite(ins.count) && ins.count > 0 ? ins.count : 0;
    const gameMoves = Math.max(gameMovesFromCounts, declaredCount);
    if (!hasAnyKey && gameMoves === 0) continue;

    sample++;
    totalMoves += gameMoves;

    const derivedMistakes =
      (Number.isFinite(counts['Erro grave']) ? counts['Erro grave'] : 0) +
      (Number.isFinite(counts['Erro']) ? counts['Erro'] : 0) +
      (Number.isFinite(counts['Chance perdida']) ? counts['Chance perdida'] : 0);

    const gameMistakes = typeof ins.mistakes === 'number' && Number.isFinite(ins.mistakes) && ins.mistakes >= 0
      ? ins.mistakes
      : derivedMistakes;

    totalMistakes += gameMistakes;
    if (gameMistakes > worstMistakeCount) {
      worstMistakeCount = gameMistakes;
      worstMistakeItem = item;
    }
  }

  const buildRow = key => {
    const [symbol, color, title] = grades[key] || ['', '#7c8b96', key];
    const count = totals[key] || 0;
    return {
      key,
      symbol,
      color,
      title,
      count,
      perGame: sample > 0 ? count / sample : null,
      share: totalMoves > 0 ? (count / totalMoves) * 100 : null
    };
  };

  const rows = GRADE_ORDER.map(buildRow);
  const errorRows = ERROR_GRADE_KEYS.map(buildRow);
  const highlightRows = HIGHLIGHT_GRADE_KEYS.map(buildRow);

  const blundersTotal = totals['Erro grave'] || 0;
  const errorsTotal = (totals['Erro grave'] || 0) + (totals['Erro'] || 0) + (totals['Chance perdida'] || 0);
  const brilliantTotal = totals['Genial'] || 0;
  const highlightsTotal = (totals['Genial'] || 0) + (totals['Grande lance'] || 0) + (totals['Melhor lance'] || 0);

  return {
    sample,
    lowSample: sample > 0 && sample < MIN_SAMPLE_FOR_CONCLUSIONS,
    totalMoves,
    totalMistakes,
    mistakesPerGame: sample > 0 ? totalMistakes / sample : null,
    blundersTotal,
    blundersPerGame: sample > 0 ? blundersTotal / sample : null,
    errorsTotal,
    brilliantTotal,
    highlightsTotal,
    worstMistakeEntry: worstMistakeItem?.entry || null,
    worstMistakeCount,
    worstMistakeBot: worstMistakeItem?.botName || null,
    rows,
    errorRows,
    highlightRows
  };
}

function buildReviewCandidates(filtered) {
  const candidates = [];
  const seen = new Set();

  // 1. Most recent unreviewed / without insights (up to 2)
  for (const item of filtered) {
    if (item.hasInsights) continue;
    if (seen.has(item.entry)) continue;
    seen.add(item.entry);
    candidates.push({
      entry: item.entry,
      botName: item.botName,
      date: item.date,
      score: item.score,
      side: item.side,
      accuracy: item.hasAccuracy ? item.entry.accuracy : null,
      tag: item.hasAccuracy ? 'Atualizar análise' : 'Sem revisão',
      reason: item.hasAccuracy
        ? 'Partida antiga sem dados de fases e tipos de erro.'
        : 'Revise para medir precisão, fases e identificar a abertura.'
    });
    if (candidates.length >= 2) break;
  }

  // 2. Reviewed games with notable mistakes (fill up to 4)
  const reviewedWithMistakes = filtered
    .filter(item => item.hasInsights && !seen.has(item.entry))
    .map(item => {
      const ins = item.entry.insights || {};
      const counts = ins.counts || {};
      const m = typeof ins.mistakes === 'number' && Number.isFinite(ins.mistakes)
        ? ins.mistakes
        : (counts['Erro grave'] || 0) + (counts['Erro'] || 0) + (counts['Chance perdida'] || 0);
      return { item, mistakes: m };
    })
    .filter(x => x.mistakes > 0)
    .sort((a, b) => b.mistakes - a.mistakes || (b.item.date || 0) - (a.item.date || 0));

  for (const { item, mistakes } of reviewedWithMistakes) {
    if (candidates.length >= 4) break;
    seen.add(item.entry);
    candidates.push({
      entry: item.entry,
      botName: item.botName,
      date: item.date,
      score: item.score,
      side: item.side,
      accuracy: item.hasAccuracy ? item.entry.accuracy : null,
      tag: `${mistakes} ${mistakes === 1 ? 'erro' : 'erros'}`,
      reason: item.opening
        ? `${item.opening.eco ? item.opening.eco + ' · ' : ''}${item.opening.family}`
        : 'Partida com pontos críticos para rever.'
    });
  }

  return candidates;
}

function plural(n, singular, pluralWord) {
  return `${n} ${n === 1 ? singular : pluralWord}`;
}

function sideText(side) {
  return side === 'b' ? 'Pretas' : 'Brancas';
}

function fmtPct(value) {
  return value === null || !Number.isFinite(value) ? '—' : `${Math.round(value)}%`;
}

function fmtDec(value) {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(1).replace('.', ',');
}

function buildNextTraining({
  totalAllGames,
  filtered,
  summary,
  openings,
  phases,
  movePatterns,
  byColor,
  dueErrorsCount = 0
}) {
  if (totalAllGames === 0) {
    return {
      kind: 'empty',
      badge: 'Comece por aqui',
      title: 'Jogue sua primeira partida para iniciar o diagnóstico',
      explanation: 'Assim que você encerrar e revisar partidas no Roque, este painel mostra sua evolução de rating, desempenho em aberturas e onde focar seu próximo treino.',
      sampleNote: '0 partidas registradas',
      primaryAction: { type: 'play', label: 'Jogar primeira partida' },
      secondaryAction: null
    };
  }

  if (filtered.length === 0) {
    return {
      kind: 'filtered-empty',
      badge: 'Filtro sem partidas',
      title: 'Nenhuma partida encontrada neste recorte',
      explanation: `Você tem ${plural(totalAllGames, 'partida registrada', 'partidas registradas')} no total, mas nenhuma corresponde ao período e tipo selecionados.`,
      sampleNote: `0 de ${totalAllGames} partidas no filtro`,
      primaryAction: { type: 'reset-filters', label: 'Ver todas as partidas' },
      secondaryAction: null
    };
  }

  const unreviewedItems = filtered.filter(item => !item.hasInsights);
  const safeDue = Number.isFinite(Number(dueErrorsCount)) && Number(dueErrorsCount) > 0 ? Math.floor(Number(dueErrorsCount)) : 0;

  // Candidate weak opening with reliable sample (>= 3)
  const weakOpening = openings.rows
    .filter(op => op.games >= MIN_SAMPLE_FOR_CONCLUSIONS && op.scoreRate !== null && op.scoreRate < 48)
    .sort((a, b) => a.scoreRate - b.scoreRate || b.games - a.games)[0] || null;

  // Most played opening (for secondary or opening-phase focus)
  const topOpening = openings.rows[0] || null;

  // 1. Legacy / no detailed insights at all -> suggest reviewing a specific match!
  if (summary.insightsCount === 0 && unreviewedItems.length > 0) {
    const target = unreviewedItems[0];
    const hasLegacyAcc = summary.accuracySample > 0;
    const secondaryAction = safeDue > 0
      ? { type: 'errors', label: `Treinar meus erros (${safeDue})` }
      : weakOpening
        ? {
            type: 'mentor',
            label: weakOpening.eco ? `Treinar ${weakOpening.eco}` : 'Treinar abertura',
            query: weakOpening.mentorQuery,
            color: weakOpening.side
          }
        : { type: 'puzzles', label: 'Treinar táticas' };

    return {
      kind: 'unlock-insights',
      badge: 'Destrave sua análise',
      title: `Revise sua partida contra ${target.botName}`,
      explanation: hasLegacyAcc
        ? `Você tem ${plural(summary.total, 'partida', 'partidas')} neste recorte, mas ainda sem análise detalhada de fases e padrões de erro (partidas antigas ou não revisadas). Reabra uma revisão para gerar o diagnóstico completo.`
        : `Você tem ${plural(summary.total, 'partida', 'partidas')} neste recorte, mas nenhuma foi revisada ainda. Revisar a partida contra ${target.botName} mede sua precisão real, identifica a abertura e salva seus erros para treinar.`,
      sampleNote: `${summary.insightsCount} de ${summary.total} com análise detalhada`,
      primaryAction: { type: 'review', label: `Revisar contra ${target.botName}`, entry: target.entry },
      secondaryAction
    };
  }

  // 2. Spaced-repetition errors waiting AND meaningful error pattern (or >= 3 due errors)
  const highErrorPattern = movePatterns.sample >= 2 && (
    (movePatterns.blundersPerGame !== null && movePatterns.blundersPerGame >= 1) ||
    (movePatterns.mistakesPerGame !== null && movePatterns.mistakesPerGame >= 2.5)
  );
  if (safeDue > 0 && (highErrorPattern || safeDue >= 3)) {
    const errorBit = movePatterns.sample > 0
      ? `Nas ${plural(movePatterns.sample, 'partida revisada', 'partidas revisadas')}, sua média foi de ${fmtDec(movePatterns.mistakesPerGame)} erros decisivos por jogo (${movePatterns.blundersTotal} ${movePatterns.blundersTotal === 1 ? 'capivarada' : 'capivaradas'}). `
      : '';
    const secondaryAction = weakOpening
      ? {
          type: 'mentor',
          label: weakOpening.eco ? `Treinar ${weakOpening.eco} (${sideText(weakOpening.side)})` : 'Treinar abertura',
          query: weakOpening.mentorQuery,
          color: weakOpening.side
        }
      : movePatterns.worstMistakeEntry
        ? { type: 'review', label: 'Rever partida crítica', entry: movePatterns.worstMistakeEntry }
        : null;

    return {
      kind: 'errors',
      badge: 'Prioridade prática',
      title: `Refaça ${plural(safeDue, 'erro pendente', 'erros pendentes')} das suas partidas`,
      explanation: `${errorBit}Você já tem ${plural(safeDue, 'posição pronta', 'posições prontas')} na fila de revisão espaçada para corrigir na prática os lances que mais custaram pontos.`,
      sampleNote: `Base: ${plural(movePatterns.sample, 'partida analisada', 'partidas analisadas')} · ${plural(safeDue, 'erro na fila', 'erros na fila')}`,
      primaryAction: { type: 'errors', label: `Treinar meus erros (${safeDue})` },
      secondaryAction
    };
  }

  // 3. Weak opening with reliable sample (>= 3 games, scoreRate < 48%)
  if (weakOpening) {
    const opTag = weakOpening.eco ? `${weakOpening.eco} · ${weakOpening.name}` : weakOpening.name;
    const accBit = weakOpening.avgAccuracy !== null
      ? ` e precisão média de ${fmtPct(weakOpening.avgAccuracy)}`
      : '';
    return {
      kind: 'opening',
      badge: 'Ponto de ganho na abertura',
      title: `Treine ${opTag} de ${sideText(weakOpening.side)}`,
      explanation: `Em ${plural(weakOpening.games, 'partida', 'partidas')} de ${sideText(weakOpening.side)} nessa abertura, seu aproveitamento foi de ${fmtPct(weakOpening.scoreRate)} (${weakOpening.wins}V · ${weakOpening.draws}E · ${weakOpening.losses}D)${accBit}. Praticar os lances principais com o professor traz posições mais confortáveis logo no início.`,
      sampleNote: `Amostra da abertura: ${plural(weakOpening.games, 'partida', 'partidas')} de ${sideText(weakOpening.side)}`,
      primaryAction: {
        type: 'mentor',
        label: weakOpening.eco ? `Treinar ${weakOpening.eco} (${sideText(weakOpening.side)})` : `Treinar abertura (${sideText(weakOpening.side)})`,
        query: weakOpening.mentorQuery,
        color: weakOpening.side
      },
      secondaryAction: weakOpening.latestEntry
        ? { type: 'review', label: 'Rever partida dessa linha', entry: weakOpening.latestEntry }
        : (safeDue > 0 ? { type: 'errors', label: `Treinar meus erros (${safeDue})` } : null)
    };
  }

  // 4. Reliable weakest phase (sample >= 3, avg < 76%)
  if (phases.weakest && phases.weakest.avg < 76) {
    const wp = phases.weakest;
    if (wp.index === 0) {
      const targetOp = openings.rows.slice().sort((a, b) => (a.scoreRate ?? 100) - (b.scoreRate ?? 100) || b.games - a.games)[0] || topOpening;
      const weakerColor = byColor.b.total >= MIN_SAMPLE_FOR_CONCLUSIONS && byColor.w.total >= MIN_SAMPLE_FOR_CONCLUSIONS && (byColor.b.scoreRate ?? 100) < (byColor.w.scoreRate ?? 100) ? 'b' : 'w';
      const query = targetOp ? targetOp.mentorQuery : '';
      const color = targetOp ? targetOp.side : weakerColor;
      return {
        kind: 'phase-opening',
        badge: 'Foco na abertura (lances 1–8)',
        title: targetOp
          ? `Firme seus primeiros lances com ${targetOp.eco || targetOp.name}`
          : 'Fortaleça seus primeiros 8 lances na abertura',
        explanation: `Na abertura (8 primeiros pares), sua precisão média foi de ${fmtPct(wp.avg)} em ${plural(wp.sample, 'partida revisada', 'partidas revisadas')} — sua fase com maior espaço para evoluir. Treinar planos simples evita perder tempo ou material cedo.`,
        sampleNote: `Amostra da fase: ${plural(wp.sample, 'partida revisada', 'partidas revisadas')}`,
        primaryAction: {
          type: 'mentor',
          label: targetOp?.eco ? `Treinar ${targetOp.eco} (${sideText(color)})` : 'Treinar aberturas com professor',
          query,
          color
        },
        secondaryAction: wp.lowestEntry ? { type: 'review', label: 'Rever abertura crítica', entry: wp.lowestEntry } : null
      };
    }

    if (wp.index === 1) {
      const missedChances = movePatterns.rows.find(r => r.key === 'Chance perdida')?.count || 0;
      const extraBit = missedChances > 0
        ? ` Também surgiram ${plural(missedChances, 'chance perdida', 'chances perdidas')} nessas revisões.`
        : '';
      return {
        kind: 'phase-middlegame',
        badge: 'Foco no meio-jogo (lances 9–30)',
        title: 'Afie sua visão tática no meio-jogo',
        explanation: `Entre os lances 9 e 30, sua precisão média foi de ${fmtPct(wp.avg)} em ${plural(wp.sample, 'partida revisada', 'partidas revisadas')}, abaixo das demais fases.${extraBit} Resolver táticas curtas ajuda a proteger peças soltas e encontrar golpes decisivos.`,
        sampleNote: `Amostra da fase: ${plural(wp.sample, 'partida revisada', 'partidas revisadas')}`,
        primaryAction: { type: 'puzzles', label: 'Treinar táticas agora' },
        secondaryAction: safeDue > 0
          ? { type: 'errors', label: `Treinar meus erros (${safeDue})` }
          : (wp.lowestEntry ? { type: 'review', label: 'Rever meio-jogo crítico', entry: wp.lowestEntry } : null)
      };
    }

    // Endgame (index 2)
    return {
      kind: 'phase-endgame',
      badge: 'Foco no final (lance 31+)',
      title: 'Converta melhor seus finais de partida',
      explanation: `Nas partidas que chegaram ao final (lance 31+), sua precisão média foi de ${fmtPct(wp.avg)} em ${plural(wp.sample, 'partida revisada', 'partidas revisadas')}. Rever um final jogado por você mostra como ativar o rei e evitar erros sob pressão.`,
      sampleNote: `Amostra da fase: ${plural(wp.sample, 'partida revisada', 'partidas revisadas')}`,
      primaryAction: wp.lowestEntry
        ? { type: 'review', label: 'Rever partida com final difícil', entry: wp.lowestEntry }
        : { type: 'puzzles', label: 'Treinar táticas de cálculo' },
      secondaryAction: wp.lowestEntry ? { type: 'puzzles', label: 'Treinar táticas' } : null
    };
  }

  // 5. Any pending due errors even without extreme blunder average
  if (safeDue > 0) {
    return {
      kind: 'errors',
      badge: 'Revisão espaçada pronta',
      title: `Revise ${plural(safeDue, 'posição salva', 'posições salvas')} em Meus erros`,
      explanation: `Você tem ${plural(safeDue, 'erro', 'erros')} das suas partidas aguardando revisão hoje. Refazer essas posições fixa o padrão correto antes da próxima partida.`,
      sampleNote: `${plural(safeDue, 'posição pronta', 'posições prontas')} · ${plural(summary.insightsCount, 'partida analisada', 'partidas analisadas')}`,
      primaryAction: { type: 'errors', label: `Treinar meus erros (${safeDue})` },
      secondaryAction: unreviewedItems[0]
        ? { type: 'review', label: `Revisar contra ${unreviewedItems[0].botName}`, entry: unreviewedItems[0].entry }
        : null
    };
  }

  // 6. Notable mistakes in reviewed games without due queue -> review the worst game
  if (movePatterns.sample >= 2 && movePatterns.mistakesPerGame !== null && movePatterns.mistakesPerGame >= 2 && movePatterns.worstMistakeEntry) {
    return {
      kind: 'review-mistakes',
      badge: 'Aprenda com seus lances',
      title: `Reveja a partida contra ${movePatterns.worstMistakeBot}`,
      explanation: `Sua média atual é de ${fmtDec(movePatterns.mistakesPerGame)} erros decisivos por partida em ${plural(movePatterns.sample, 'jogo analisado', 'jogos analisados')}. A partida contra ${movePatterns.worstMistakeBot} teve ${plural(movePatterns.worstMistakeCount, 'erro decisivo', 'erros decisivos')} e rende ótimo estudo.`,
      sampleNote: `Amostra: ${plural(movePatterns.sample, 'partida analisada', 'partidas analisadas')}`,
      primaryAction: { type: 'review', label: `Rever contra ${movePatterns.worstMistakeBot}`, entry: movePatterns.worstMistakeEntry },
      secondaryAction: { type: 'puzzles', label: 'Treinar táticas' }
    };
  }

  // 7. Unreviewed games remain while insights sample is still small (< 3)
  if (unreviewedItems.length > 0 && summary.insightsCount < MIN_SAMPLE_FOR_CONCLUSIONS) {
    const target = unreviewedItems[0];
    return {
      kind: 'review-more',
      badge: 'Amplie sua amostra',
      title: `Revise mais partidas para um diagnóstico firme`,
      explanation: `Por enquanto há ${plural(summary.insightsCount, 'partida com análise completa', 'partidas com análise completa')} e ${plural(unreviewedItems.length, 'partida ainda sem revisão detalhada', 'partidas ainda sem revisão detalhada')}. Revisar o jogo contra ${target.botName} evita conclusões precipitadas com pouca amostra.`,
      sampleNote: `${summary.insightsCount} analisadas · ${unreviewedItems.length} pendentes`,
      primaryAction: { type: 'review', label: `Revisar contra ${target.botName}`, entry: target.entry },
      secondaryAction: topOpening
        ? {
            type: 'mentor',
            label: topOpening.eco ? `Treinar ${topOpening.eco}` : 'Treinar abertura',
            query: topOpening.mentorQuery,
            color: topOpening.side
          }
        : { type: 'puzzles', label: 'Treinar táticas' }
    };
  }

  // 8. Small overall sample (< 3) — honest caution, no fake weakness claims
  if (summary.total < MIN_SAMPLE_FOR_CONCLUSIONS) {
    return {
      kind: 'small-sample',
      badge: 'Amostra inicial',
      title: 'Continue acumulando partidas para revelar padrões claros',
      explanation: `Com apenas ${plural(summary.total, 'partida', 'partidas')} neste recorte, ainda é cedo para cravar um ponto fraco definitivo. Enquanto joga mais partidas, táticas rápidas mantêm o cálculo afiado.`,
      sampleNote: `Amostra atual: ${plural(summary.total, 'partida', 'partidas')} (ideal: 3+ por categoria)`,
      primaryAction: { type: 'puzzles', label: 'Treinar táticas' },
      secondaryAction: topOpening
        ? {
            type: 'mentor',
            label: topOpening.eco ? `Treinar ${topOpening.eco} (${sideText(topOpening.side)})` : 'Treinar abertura',
            query: topOpening.mentorQuery,
            color: topOpening.side
          }
        : { type: 'play', label: 'Jogar nova partida' }
    };
  }

  // 9. Balanced / strong profile with solid sample
  const accNote = summary.avgAccuracy !== null
    ? `precisão média de ${fmtPct(summary.avgAccuracy)} em ${plural(summary.accuracySample, 'partida revisada', 'partidas revisadas')}`
    : `${plural(summary.total, 'partida analisada', 'partidas analisadas')}`;
  return {
    kind: 'keep-momentum',
    badge: 'Desempenho consistente',
    title: 'Mantenha o ritmo com táticas e aprofundamento de aberturas',
    explanation: `Você está com ${fmtPct(summary.scoreRate)} de aproveitamento em ${plural(summary.total, 'partida', 'partidas')} e ${accNote}, sem um ponto crítico gritante. Desafie seu cálculo com táticas ou aprofunde sua abertura mais jogada.`,
    sampleNote: `Base: ${plural(summary.total, 'partida', 'partidas')} · ${plural(summary.insightsCount, 'análise completa', 'análises completas')}`,
    primaryAction: { type: 'puzzles', label: 'Treinar táticas' },
    secondaryAction: topOpening
      ? {
          type: 'mentor',
          label: topOpening.eco ? `Aprofundar ${topOpening.eco} (${sideText(topOpening.side)})` : 'Aprofundar abertura',
          query: topOpening.mentorQuery,
          color: topOpening.side
        }
      : null
  };
}

export function buildInsightsModel({
  bots = [],
  historyList = [],
  rating = 800,
  period = 'all',
  mode = 'all',
  dueErrorsCount = 0,
  now = Date.now()
} = {}) {
  const safePeriod = period === '7' || period === '30' ? period : 'all';
  const safeMode = mode === 'rated' || mode === 'training' ? mode : 'all';
  const safeRating = Number.isFinite(Number(rating)) ? Math.round(Number(rating)) : 800;

  const annotated = reconstructRatingTimeline(historyList, safeRating, bots);
  const filtered = filterAnnotatedHistory(annotated, { period: safePeriod, mode: safeMode, now });

  const baseSummary = summarizeGroup(filtered);
  const ratedCount = filtered.filter(i => i.isRated).length;
  const trainingCount = filtered.filter(i => i.assisted).length;
  const reviewedCount = filtered.filter(i => i.hasAccuracy || i.hasInsights).length;
  const insightsCount = filtered.filter(i => i.hasInsights).length;
  const unreviewedCount = filtered.length - insightsCount;
  const ratedDeltaSum = ratedCount > 0
    ? filtered.filter(i => i.isRated).reduce((acc, i) => acc + i.effectiveDelta, 0)
    : null;

  const summary = {
    ...baseSummary,
    ratedCount,
    trainingCount,
    reviewedCount,
    insightsCount,
    unreviewedCount,
    netDelta: ratedDeltaSum
  };

  const ratingSeries = buildRatingSeries(filtered, safeRating, safeMode);
  const byColor = {
    w: summarizeGroup(filtered.filter(i => i.side === 'w')),
    b: summarizeGroup(filtered.filter(i => i.side === 'b'))
  };
  const openings = buildOpeningsStats(filtered);
  const phases = buildPhasesStats(filtered);
  const movePatterns = buildMovePatterns(filtered);
  const reviewCandidates = buildReviewCandidates(filtered);
  const nextTraining = buildNextTraining({
    totalAllGames: annotated.length,
    filtered,
    summary,
    openings,
    phases,
    movePatterns,
    byColor,
    dueErrorsCount
  });

  return {
    totalAllGames: annotated.length,
    filters: { period: safePeriod, mode: safeMode },
    summary,
    ratingSeries,
    byColor,
    openings,
    phases,
    movePatterns,
    reviewCandidates,
    nextTraining
  };
}
