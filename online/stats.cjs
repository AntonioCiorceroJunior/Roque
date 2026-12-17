'use strict';

const KNOWN_REASONS = new Set([
  'checkmate',
  'resign',
  'timeout',
  'draw_agreed',
  'stalemate',
  'threefold',
  'insufficient',
  'fifty_moves',
]);

const REASON_ORDER = [
  'checkmate',
  'resign',
  'timeout',
  'draw_agreed',
  'stalemate',
  'threefold',
  'insufficient',
  'fifty_moves',
  'other',
];

function safeMovesLength(movesJson) {
  if (!movesJson) return 0;
  try {
    const parsed = JSON.parse(movesJson);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function buildBucket(wins, draws, losses) {
  const games = wins + draws + losses;
  const points = Math.round((wins + draws * 0.5) * 10) / 10;
  const scoreRate = games > 0 ? Math.round(((wins + draws * 0.5) / games) * 1000) / 10 : null;
  return { games, wins, draws, losses, points, scoreRate };
}

function resolveParticipantOutcome(row, userId) {
  if (!row || !userId) return null;
  if (!row.white_user_id || !row.black_user_id) return null;
  if (row.white_user_id === row.black_user_id) return null;

  let color = null;
  if (row.white_user_id === userId) color = 'w';
  else if (row.black_user_id === userId) color = 'b';
  else return null;

  let outcome = null;
  if (row.result === '1/2-1/2') {
    outcome = 'draw';
  } else if (row.result === '1-0') {
    outcome = color === 'w' ? 'win' : 'loss';
  } else if (row.result === '0-1') {
    outcome = color === 'b' ? 'win' : 'loss';
  } else if (row.winner_user_id) {
    outcome = row.winner_user_id === userId ? 'win' : 'loss';
  }

  if (!outcome) return null;
  return { color, outcome };
}

function formatPtNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');
}

function pluralGames(count) {
  return count === 1 ? '1 partida encerrada' : `${count} partidas encerradas`;
}

function buildImprovementTip({ overall, byColor, reasonCounts, trends }) {
  const games = overall.games;

  if (games === 0) {
    return {
      sampleLevel: 'empty',
      title: 'Conclua sua primeira partida',
      body: 'Assim que você finalizar partidas privadas no Roque Online, este painel reunirá seu desempenho por cor, motivos de término e sugestões práticas baseadas nos seus próprios jogos.',
      basis: 'Nenhuma partida encerrada ainda.',
    };
  }

  const timeoutLosses = reasonCounts.get('timeout')?.losses || 0;
  const checkmateLosses = reasonCounts.get('checkmate')?.losses || 0;
  const resignLosses = reasonCounts.get('resign')?.losses || 0;

  if (games < 4) {
    const basis = `Baseado em ${pluralGames(games)} — amostra inicial, ainda cedo para generalizar.`;

    if (timeoutLosses > 0) {
      return {
        sampleLevel: 'small',
        title: 'Amostra inicial — fique de olho no relógio',
        body: `Você concluiu apenas ${pluralGames(games)}, então ainda é cedo para cravar padrões. Como já houve derrota por tempo, experimentar ritmos com acréscimo (como 10 min + 5s) ajuda a jogar com mais tranquilidade enquanto sua amostra cresce.`,
        basis,
      };
    }

    if (byColor.white.games === 0 || byColor.black.games === 0) {
      const playedLabel = byColor.white.games > 0 ? 'Brancas' : 'Pretas';
      const missingLabel = byColor.white.games > 0 ? 'Pretas' : 'Brancas';
      return {
        sampleLevel: 'small',
        title: 'Amostra inicial — experimente jogar com as duas cores',
        body: `Até agora você finalizou ${pluralGames(games)}, todas de ${playedLabel}. Com poucos jogos não dá para tirar conclusões definitivas; jogar também de ${missingLabel} (ou no modo Aleatório) ajuda a formar uma base mais equilibrada.`,
        basis,
      };
    }

    return {
      sampleLevel: 'small',
      title: 'Amostra inicial — siga acumulando partidas',
      body: `Você soma ${pluralGames(games)} (${overall.wins}V · ${overall.draws}E · ${overall.losses}D, ${formatPtNumber(overall.scoreRate)}% de aproveitamento). Ainda são poucos jogos para apontar uma tendência segura; a partir de 4 a 6 partidas encerradas, padrões por cor e motivo de término ficam mais claros.`,
      basis,
    };
  }

  const sampleLevel = games >= 10 ? 'solid' : 'moderate';
  const basis =
    sampleLevel === 'solid'
      ? `Baseado em ${pluralGames(games)}.`
      : `Baseado em ${pluralGames(games)} (amostra moderada).`;

  if (overall.losses > 0 && timeoutLosses >= 2 && timeoutLosses / overall.losses >= 0.4) {
    return {
      sampleLevel,
      title: 'Dê mais fôlego ao relógio nas fases decisivas',
      body: `${timeoutLosses} de suas ${overall.losses} derrotas foram por tempo esgotado. Tente jogar com acréscimo por lance (+3s ou +5s) ou ritmos de 10 a 15 minutos para decidir posições críticas sem apuros de tempo.`,
      basis,
    };
  }

  if (
    byColor.white.games >= 2 &&
    byColor.black.games >= 2 &&
    byColor.white.scoreRate !== null &&
    byColor.black.scoreRate !== null &&
    Math.abs(byColor.white.scoreRate - byColor.black.scoreRate) >= 20
  ) {
    const whiteWeaker = byColor.white.scoreRate < byColor.black.scoreRate;
    const weakerLabel = whiteWeaker ? 'Brancas' : 'Pretas';
    const strongerLabel = whiteWeaker ? 'Pretas' : 'Brancas';
    const weaker = whiteWeaker ? byColor.white : byColor.black;
    const stronger = whiteWeaker ? byColor.black : byColor.white;
    return {
      sampleLevel,
      title: `Equilibre seu aproveitamento de ${weakerLabel}`,
      body: `Seu aproveitamento está em ${formatPtNumber(weaker.scoreRate)}% de ${weakerLabel} (${weaker.games} jogos) contra ${formatPtNumber(stronger.scoreRate)}% de ${strongerLabel} (${stronger.games} jogos). Vale criar algumas partidas escolhendo ${weakerLabel} para praticar os primeiros lances desse lado com calma.`,
      basis,
    };
  }

  if (overall.losses > 0 && checkmateLosses >= 2 && checkmateLosses / overall.losses >= 0.5) {
    return {
      sampleLevel,
      title: 'Reforce a segurança do rei antes de partir para o ataque',
      body: `${checkmateLosses} de suas ${overall.losses} derrotas terminaram em xeque-mate. Antes de avançar peças, confira ameaças diretas ao seu rei e procure fazer o roque cedo para manter a posição protegida.`,
      basis,
    };
  }

  if (overall.losses > 0 && resignLosses >= 2 && resignLosses / overall.losses >= 0.5) {
    return {
      sampleLevel,
      title: 'Teste a defesa por mais alguns lances em posições difíceis',
      body: `${resignLosses} de suas ${overall.losses} derrotas terminaram por desistência. Mesmo quando a posição parece desconfortável, seguir jogando treina recursos defensivos e pode abrir chances de reação ou empate.`,
      basis,
    };
  }

  if (overall.draws >= 2 && overall.draws / games >= 0.4) {
    return {
      sampleLevel,
      title: 'Crie planos simples para pressionar posições equilibradas',
      body: `${overall.draws} das suas ${games} partidas terminaram empatadas. Em jogos parelhos, manter peças ativas e melhorar a pior peça aos poucos ajuda a testar a defesa do adversário.`,
      basis,
    };
  }

  if (trends.direction === 'down' && trends.recentRecord.scoreRate !== null) {
    return {
      sampleLevel,
      title: 'Retome o ritmo com partidas mais calmas',
      body: `Nos últimos ${trends.recentWindow} jogos seu aproveitamento foi de ${formatPtNumber(trends.recentRecord.scoreRate)}%, abaixo da sua média geral (${formatPtNumber(overall.scoreRate)}%). Jogar em um controle de tempo mais confortável e revisar a sequência final de lances pode ajudar a estabilizar o ritmo.`,
      basis,
    };
  }

  if (overall.scoreRate !== null && overall.scoreRate >= 65) {
    return {
      sampleLevel,
      title: 'Bom desempenho — varie cores e controles de tempo',
      body: `Você mantém ${formatPtNumber(overall.scoreRate)}% de aproveitamento em ${games} partidas (${overall.wins}V · ${overall.draws}E · ${overall.losses}D). Alternar cores e experimentar ritmos diferentes ajuda a consolidar o jogo em situações novas.`,
      basis,
    };
  }

  return {
    sampleLevel,
    title: 'Evolução equilibrada na sua amostra atual',
    body: `Em ${games} partidas encerradas (${overall.wins}V · ${overall.draws}E · ${overall.losses}D, ${formatPtNumber(overall.scoreRate)}% de aproveitamento), seus resultados estão distribuídos sem um único gargalo dominante. Continue alternando Brancas e Pretas e acompanhando como suas partidas terminam.`,
    basis,
  };
}

function computeUserStatsFromRows(rows, userId) {
  const entries = [];
  let totalWins = 0;
  let totalDraws = 0;
  let totalLosses = 0;
  let whiteWins = 0;
  let whiteDraws = 0;
  let whiteLosses = 0;
  let blackWins = 0;
  let blackDraws = 0;
  let blackLosses = 0;
  let totalMoves = 0;

  const reasonCounts = new Map();

  for (const row of rows) {
    const resolved = resolveParticipantOutcome(row, userId);
    if (!resolved) continue;

    const { color, outcome } = resolved;
    const moveCount = safeMovesLength(row.moves_json);
    totalMoves += moveCount;

    if (outcome === 'win') totalWins += 1;
    else if (outcome === 'draw') totalDraws += 1;
    else totalLosses += 1;

    if (color === 'w') {
      if (outcome === 'win') whiteWins += 1;
      else if (outcome === 'draw') whiteDraws += 1;
      else whiteLosses += 1;
    } else {
      if (outcome === 'win') blackWins += 1;
      else if (outcome === 'draw') blackDraws += 1;
      else blackLosses += 1;
    }

    const rawReason = typeof row.result_reason === 'string' ? row.result_reason.trim() : '';
    const normalizedReason = rawReason ? (KNOWN_REASONS.has(rawReason) ? rawReason : 'other') : null;

    if (normalizedReason) {
      let bucket = reasonCounts.get(normalizedReason);
      if (!bucket) {
        bucket = { reason: normalizedReason, count: 0, wins: 0, draws: 0, losses: 0 };
        reasonCounts.set(normalizedReason, bucket);
      }
      bucket.count += 1;
      if (outcome === 'win') bucket.wins += 1;
      else if (outcome === 'draw') bucket.draws += 1;
      else bucket.losses += 1;
    }

    entries.push({
      outcome,
      color,
      result: row.result || null,
      reason: normalizedReason,
      moveCount,
      timeControlSec: Number(row.time_control_sec) || 0,
      incrementSec: Number(row.increment_sec) || 0,
      finishedAt: row.finished_at ?? row.updated_at ?? null,
    });
  }

  const overall = buildBucket(totalWins, totalDraws, totalLosses);
  const byColor = {
    white: buildBucket(whiteWins, whiteDraws, whiteLosses),
    black: buildBucket(blackWins, blackDraws, blackLosses),
  };

  const reasons = Array.from(reasonCounts.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return REASON_ORDER.indexOf(a.reason) - REASON_ORDER.indexOf(b.reason);
    })
    .map((item) => ({
      ...item,
      share: overall.games > 0 ? Math.round((item.count / overall.games) * 1000) / 10 : 0,
    }));

  const recent = entries.slice(0, 10);

  // Tendência recente (últimos até 5 jogos)
  const recentWindow = Math.min(entries.length, 5);
  let rWins = 0;
  let rDraws = 0;
  let rLosses = 0;
  for (let i = 0; i < recentWindow; i += 1) {
    if (entries[i].outcome === 'win') rWins += 1;
    else if (entries[i].outcome === 'draw') rDraws += 1;
    else rLosses += 1;
  }
  const recentRecord = buildBucket(rWins, rDraws, rLosses);

  // Sequência atual (a partir do jogo mais recente)
  const currentStreak = { type: null, count: 0 };
  if (entries.length > 0) {
    currentStreak.type = entries[0].outcome;
    for (const entry of entries) {
      if (entry.outcome === currentStreak.type) currentStreak.count += 1;
      else break;
    }
  }

  // Melhor sequência de vitórias
  let bestWinStreak = 0;
  let runningWins = 0;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (entries[i].outcome === 'win') {
      runningWins += 1;
      if (runningWins > bestWinStreak) bestWinStreak = runningWins;
    } else {
      runningWins = 0;
    }
  }

  // Direção só com amostra mínima de 6 jogos para evitar extrapolação
  let direction = 'insufficient';
  if (entries.length >= 6) {
    let prevWins = 0;
    let prevDraws = 0;
    let prevLosses = 0;
    for (let i = 5; i < entries.length; i += 1) {
      if (entries[i].outcome === 'win') prevWins += 1;
      else if (entries[i].outcome === 'draw') prevDraws += 1;
      else prevLosses += 1;
    }
    const previousRecord = buildBucket(prevWins, prevDraws, prevLosses);
    if (recentRecord.scoreRate !== null && previousRecord.scoreRate !== null) {
      const diff = recentRecord.scoreRate - previousRecord.scoreRate;
      if (diff >= 10) direction = 'up';
      else if (diff <= -10) direction = 'down';
      else direction = 'steady';
    }
  }

  const trends = {
    recentWindow,
    recentRecord,
    currentStreak,
    bestWinStreak,
    direction,
    avgMoveCount: overall.games > 0 ? Math.round((totalMoves / overall.games) * 10) / 10 : null,
  };

  const tip = buildImprovementTip({ overall, byColor, reasonCounts, trends });

  return {
    totalGames: overall.games,
    overall,
    byColor,
    reasons,
    recent,
    trends,
    tip,
  };
}

function getUserStats(db, userId) {
  if (!userId || typeof userId !== 'string') {
    return computeUserStatsFromRows([], null);
  }

  const rows = db
    .prepare(
      `SELECT
         white_user_id,
         black_user_id,
         result,
         result_reason,
         winner_user_id,
         time_control_sec,
         increment_sec,
         moves_json,
         finished_at,
         updated_at
       FROM rooms
       WHERE status = 'finished'
         AND white_user_id IS NOT NULL
         AND black_user_id IS NOT NULL
         AND (white_user_id = ? OR black_user_id = ?)
       ORDER BY COALESCE(finished_at, updated_at) DESC, rowid DESC`
    )
    .all(userId, userId);

  return computeUserStatsFromRows(rows, userId);
}

module.exports = {
  getUserStats,
  computeUserStatsFromRows,
};
