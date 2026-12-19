import moveTimes from "./duel-times.json" with { type: "json" };
/**
 * Relógio configurável e simulador de reflexão natural para Duelo de Mestres.
 * Módulo puro sem dependências de DOM ou Node no nível superior.
 */

export const TIME_PRESETS = Object.freeze([
  { value: '0', label: 'Sem relógio', baseSec: 0, incSec: 0 },
  { value: '1+0', label: '1+0 · Bullet', baseSec: 60, incSec: 0 },
  { value: '2+1', label: '2+1 · Bullet', baseSec: 120, incSec: 1 },
  { value: '3+0', label: '3+0 · Blitz', baseSec: 180, incSec: 0 },
  { value: '3+2', label: '3+2 · Blitz', baseSec: 180, incSec: 2 },
  { value: '5+0', label: '5+0 · Blitz', baseSec: 300, incSec: 0 },
  { value: '5+3', label: '5+3 · Blitz', baseSec: 300, incSec: 3 },
  { value: '10+0', label: '10+0 · Rápido', baseSec: 600, incSec: 0 },
  { value: '10+5', label: '10+5 · Rápido', baseSec: 600, incSec: 5 },
  { value: '15+10', label: '15+10 · Rápido', baseSec: 900, incSec: 10 },
  { value: '90+30', label: '90+30 · Clássico', baseSec: 5400, incSec: 30 },
  { value: '120+30', label: '120+30 · Clássico', baseSec: 7200, incSec: 30 },
  { value: 'custom', label: 'Personalizado…', baseSec: null, incSec: null }
]);

const PRESET_MAP = new Map(TIME_PRESETS.map(p => [p.value, p]));

const PIECE_VALUE = Object.freeze({
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0
});

const TICK_INTERVAL_MS = 50;
const UNTIMED_HARD_CAP_MS = 4800;
const TIMED_HARD_CAP_MS = 5500;
const CLASSICAL_HARD_CAP_MS = 420_000;
const MAX_CUSTOM_MINUTES = 180;
const MAX_CUSTOM_SECONDS = 59;
const MAX_CUSTOM_INCREMENT = 60;

function clampInt(value, min, max, fallback = min) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.trunc(num);
  return Math.max(min, Math.min(max, rounded));
}

function normalizeColor(color, fallback = 'w') {
  return color === 'b' ? 'b' : color === 'w' ? 'w' : fallback;
}

function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

export function normalizeCustomTime(raw = {}) {
  const minutes = clampInt(raw.minutes, 0, MAX_CUSTOM_MINUTES, 0);
  let seconds = clampInt(raw.seconds, 0, MAX_CUSTOM_SECONDS, 0);
  const increment = clampInt(raw.increment, 0, MAX_CUSTOM_INCREMENT, 0);
  if (minutes === 0 && seconds < 1) {
    seconds = 1;
  }
  const baseSec = minutes * 60 + seconds;
  return {
    minutes,
    seconds,
    increment,
    baseSec,
    incSec: increment,
    baseMs: baseSec * 1000,
    incMs: increment * 1000
  };
}

export function parseTimeControl(presetValue = '0', custom = {}) {
  const key = String(presetValue ?? '0').trim().toLowerCase();
  if (!key || key === '0' || key === 'off' || key === 'none' || key === '-') {
    return {
      mode: 'off',
      enabled: false,
      baseSec: 0,
      incSec: 0,
      baseMs: 0,
      incMs: 0
    };
  }

  if (key === 'custom') {
    const norm = normalizeCustomTime(custom);
    return {
      mode: 'custom',
      enabled: true,
      baseSec: norm.baseSec,
      incSec: norm.incSec,
      baseMs: norm.baseMs,
      incMs: norm.incMs,
      custom: norm
    };
  }

  const preset = PRESET_MAP.get(key);
  if (preset && preset.baseSec > 0) {
    return {
      mode: key,
      enabled: true,
      baseSec: preset.baseSec,
      incSec: preset.incSec,
      baseMs: preset.baseSec * 1000,
      incMs: preset.incSec * 1000
    };
  }

  const match = /^(\d+)(?:\+(\d+))?$/.exec(key);
  if (match) {
    const mins = clampInt(match[1], 0, MAX_CUSTOM_MINUTES, 0);
    const inc = clampInt(match[2] ?? 0, 0, MAX_CUSTOM_INCREMENT, 0);
    if (mins === 0 && inc === 0) {
      return { mode: 'off', enabled: false, baseSec: 0, incSec: 0, baseMs: 0, incMs: 0 };
    }
    const baseSec = Math.max(1, mins * 60);
    return {
      mode: key,
      enabled: true,
      baseSec,
      incSec: inc,
      baseMs: baseSec * 1000,
      incMs: inc * 1000
    };
  }

  return {
    mode: 'off',
    enabled: false,
    baseSec: 0,
    incSec: 0,
    baseMs: 0,
    incMs: 0
  };
}

export function formatPgnControl(control) {
  if (!control || !control.enabled || !Number.isFinite(control.baseMs) || control.baseMs <= 0) {
    return '-';
  }
  const baseSec = Math.max(1, Math.round(control.baseMs / 1000));
  const incSec = Math.max(0, Math.round((control.incMs || 0) / 1000));
  return `${baseSec}+${incSec}`;
}

function formatFriendlyControl(baseMs, incMs) {
  const totalSec = Math.max(1, Math.round(baseMs / 1000));
  const incSec = Math.max(0, Math.round((incMs || 0) / 1000));
  if (totalSec >= 60 && totalSec % 60 === 0) {
    return `${totalSec / 60}+${incSec}`;
  }
  if (totalSec >= 60) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m${String(secs).padStart(2, '0')}s+${incSec}s`;
  }
  return `${totalSec}s+${incSec}s`;
}

export function formatClockTime(ms) {
  if (!Number.isFinite(ms)) return '∞';
  if (ms <= 0) return '00:00.0';

  if (ms < 20_000) {
    const tenthsTotal = Math.ceil(ms / 100);
    if (tenthsTotal < 200) {
      const secs = Math.floor(tenthsTotal / 10);
      const tenths = tenthsTotal % 10;
      return `00:${String(secs).padStart(2, '0')}.${tenths}`;
    }
  }

  const totalSec = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function estimatePly(game) {
  let histLen = 0;
  if (typeof game?.history === 'function') {
    try {
      const h = game.history();
      if (Array.isArray(h)) histLen = h.length;
    } catch {}
  }

  let fenPly = 0;
  if (typeof game?.fen === 'function') {
    try {
      const parts = String(game.fen()).trim().split(/\s+/);
      const turn = parts[1] === 'b' ? 1 : 0;
      const fullMove = Math.max(1, Number.parseInt(parts[5], 10) || 1);
      fenPly = (fullMove - 1) * 2 + turn;
    } catch {}
  }

  return Math.max(histLen, fenPly);
}

function countBoardPieces(game) {
  if (typeof game?.board !== 'function') return 24;
  try {
    const rows = game.board();
    if (!Array.isArray(rows)) return 24;
    let count = 0;
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) {
        if (cell && cell.type && cell.type !== 'k') count++;
      }
    }
    return count;
  } catch {
    return 24;
  }
}

function moveToUci(moveObj) {
  if (!moveObj || !moveObj.from || !moveObj.to) return '';
  return `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`.toLowerCase();
}

function analyzePosition(game, decision = {}) {
  let legalMoves = [];
  if (typeof game?.moves === 'function') {
    try {
      const list = game.moves({ verbose: true });
      if (Array.isArray(list)) legalMoves = list;
    } catch {}
  }

  const inCheck = typeof game?.inCheck === 'function' ? Boolean(game.inCheck()) : false;
  const ply = estimatePly(game);
  const nonKingPieces = countBoardPieces(game);
  const targetUci = typeof decision?.move === 'string' ? decision.move.trim().toLowerCase() : '';

  let chosen = null;
  let capturesCount = 0;
  let checksCount = 0;
  let promotionsCount = 0;

  for (const m of legalMoves) {
    const san = typeof m?.san === 'string' ? m.san : '';
    if (m?.captured) capturesCount++;
    if (san.includes('+') || san.includes('#')) checksCount++;
    if (m?.promotion) promotionsCount++;
    if (!chosen && targetUci && moveToUci(m) === targetUci) {
      chosen = m;
    }
  }

  const chosenSan = typeof chosen?.san === 'string' ? chosen.san : '';
  const isCapture = Boolean(chosen?.captured);
  const isPromotion = Boolean(chosen?.promotion);
  const givesMate = chosenSan.includes('#');
  const givesCheck = chosenSan.includes('+') || givesMate;
  const attackerVal = PIECE_VALUE[chosen?.piece] || 0;
  const victimVal = PIECE_VALUE[chosen?.captured] || 0;
  const isHighStakesCapture = isCapture && (victimVal >= 5 || attackerVal > victimVal);

  return {
    legalCount: legalMoves.length,
    inCheck,
    ply,
    nonKingPieces,
    capturesCount,
    checksCount,
    promotionsCount,
    isCapture,
    isPromotion,
    givesCheck,
    givesMate,
    isHighStakesCapture
  };
}

function computePaceScale(enabled, baseMs, incMs) {
  if (!enabled || !Number.isFinite(baseMs) || baseMs <= 0) {
    return 0.9;
  }
  const effectiveSec = baseMs / 1000 + 35 * ((incMs || 0) / 1000);
  if (effectiveSec <= 15) return 0.24;
  if (effectiveSec <= 60) return 0.24 + ((effectiveSec - 15) / 45) * 0.26;
  if (effectiveSec <= 250) return 0.50 + ((effectiveSec - 60) / 190) * 0.36;
  if (effectiveSec <= 600) return 0.86 + ((effectiveSec - 250) / 350) * 0.30;
  if (effectiveSec <= 1300) return 1.16 + ((effectiveSec - 600) / 700) * 0.22;
  return 1.38 * Math.sqrt(effectiveSec / 1300);
}

/**
 * Calcula tempo alvo TOTAL (ms) de reflexão simulada e motivo curto em pt-BR.
 */
export function computeThinkPlan(game, decision = {}, options = {}) {
  const {
    thinkEnabled = true,
    enabled = false,
    remainingMs = Infinity,
    baseMs = 0,
    incMs = 0,
    random = Math.random
  } = options;

  if (!thinkEnabled) {
    return { ms: 0, reason: 'Reflexão instantânea' };
  }

  if (enabled && Number.isFinite(remainingMs) && remainingMs <= 0) {
    return { ms: 0, reason: 'Tempo esgotado' };
  }

  const info = analyzePosition(game, decision);
  const source = typeof decision?.source === 'string' ? decision.source : 'engine';
  const count = Math.max(0, Number(decision?.count) || 0);
  const total = Math.max(0, Number(decision?.total) || 0);
  const totalObs = Math.max(total, count);
  const freqRatio = totalObs > 0 ? count / totalObs : 0;

  const isForced = source === 'forced' || info.legalCount === 1;
  const hasGapCp = Number.isFinite(decision?.gapCp) && decision.gapCp >= 0;
  const gapCp = hasGapCp ? decision.gapCp : 150;
  const isCritical = !isForced && !info.givesMate && info.legalCount >= 2 &&
    (decision?.critical === true || (hasGapCp && gapCp >= 150));

  const isHighBook =
    !isForced &&
    source === 'history' &&
    (totalObs >= 20 || (info.ply < 12 && totalObs >= 8 && (count === 0 || freqRatio >= 0.3)));
  const isMidBook = !isForced && !isHighBook && source === 'history' && totalObs >= 5;
  const isRareBook = !isForced && !isHighBook && !isMidBook && source === 'history';

  let baseDuration;
  let complexityWeight;

  if (isForced) {
    baseDuration = 250;
    complexityWeight = 0.12;
  } else if (isHighBook) {
    baseDuration = 410;
    complexityWeight = 0.22;
  } else if (isMidBook) {
    baseDuration = 720;
    complexityWeight = 0.52;
  } else if (isRareBook) {
    baseDuration = 1280;
    complexityWeight = 0.85;
  } else if (source === 'style') {
    baseDuration = totalObs >= 8 ? 620 : 940;
    complexityWeight = 0.55;
  } else if (source === 'fallback') {
    baseDuration = 740;
    complexityWeight = 0.65;
  } else {
    if (info.ply < 8) {
      baseDuration = 920;
    } else if (info.nonKingPieces <= 6) {
      baseDuration = 1080;
    } else {
      baseDuration = 1220;
    }
    complexityWeight = 1.0;
  }

  let complexityAdd = 0;

  if (info.inCheck && info.legalCount > 1) {
    complexityAdd += 560;
  }

  if (info.legalCount === 2 && !isForced) {
    complexityAdd -= 240;
  } else if (info.legalCount > 24) {
    complexityAdd += Math.min(780, (info.legalCount - 24) * 32);
  }

  if (info.capturesCount >= 3) {
    complexityAdd += Math.min(680, (info.capturesCount - 2) * 145);
  }

  if (info.checksCount >= 2) {
    complexityAdd += Math.min(540, (info.checksCount - 1) * 185);
  }

  if (info.promotionsCount >= 1) {
    complexityAdd += 340;
  }

  if (info.isCapture) {
    complexityAdd += info.isHighStakesCapture ? 460 : 210;
  }

  if (info.givesMate) {
    complexityAdd -= 280;
  } else if (info.givesCheck) {
    complexityAdd += 270;
  }

  if (info.isPromotion) {
    complexityAdd += 220;
  }

  if (isRareBook && totalObs <= 3) {
    complexityAdd += 320;
  }

  if (enabled && isCritical) {
    complexityAdd += 950 + Math.min(900, Math.max(0, gapCp - 150) * 2);
    complexityWeight = Math.max(complexityWeight, 0.7);
  }

  const paceScale = computePaceScale(enabled, baseMs, incMs);
  let targetMs = Math.max(120, (baseDuration + complexityAdd * complexityWeight) * paceScale);

  const isLongControl = enabled && baseMs >= 1_800_000;
  if (isLongControl) {
    const maxPace = 1.38;
    if (isForced || isHighBook) {
      targetMs = Math.min(targetMs, (baseDuration + complexityAdd * complexityWeight) * maxPace);
    }
  }

  let timePressureFactor = 1.0;
  let hardBudgetCap = enabled ? TIMED_HARD_CAP_MS : UNTIMED_HARD_CAP_MS;

  if (isLongControl) {
    hardBudgetCap = CLASSICAL_HARD_CAP_MS;
  }

  if (enabled && Number.isFinite(remainingMs)) {
    const lowThreshold = Math.min(30_000, Math.max(10_000, baseMs * 0.22));
    const critThreshold = Math.min(10_000, Math.max(3_000, baseMs * 0.08));

    if (remainingMs < critThreshold) {
      const ratio = Math.max(0, remainingMs / critThreshold);
      timePressureFactor = 0.14 + 0.18 * ratio;
      hardBudgetCap = Math.min(
        hardBudgetCap,
        Math.min(remainingMs * 0.32, remainingMs * 0.20 + (incMs || 0) * 0.35)
      );
    } else if (remainingMs < lowThreshold) {
      const ratio = (remainingMs - critThreshold) / Math.max(1, lowThreshold - critThreshold);
      timePressureFactor = 0.32 + 0.68 * ratio;
      hardBudgetCap = Math.min(
        hardBudgetCap,
        Math.min(remainingMs * 0.28, remainingMs * 0.17 + (incMs || 0) * 0.50)
      );
    } else {
      hardBudgetCap = Math.min(
        hardBudgetCap,
        remainingMs * 0.16 + (incMs || 0) * 0.70
      );
    }

    if (remainingMs <= 1500) {
      hardBudgetCap = Math.min(hardBudgetCap, Math.max(40, remainingMs * 0.22));
    }

    if (isLongControl && baseMs > 0) {
      const scale = Math.min(1, Math.sqrt(remainingMs / baseMs));
      targetMs *= scale;
      if (!isForced && !isHighBook && !info.givesMate) {
        const budget = remainingMs / 45 + incMs * 0.75;
        targetMs = budget * Math.min(2.8, targetMs / 6000);
      }
    }

    if (timePressureFactor < 1) {
      // Apuro de tempo: manter contraste entre lances obvios e criticos.
      const tm = decision?.tacticsMeta || {};
      let tier;
      if (isCritical || tm.isOnlyGoodMove || tm.isCriticalTrap) tier = [1600, 4200];
      else if (isForced || isHighBook || info.givesMate) tier = [150, 450];
      else if ((info.inCheck && info.legalCount > 1) || info.givesCheck || info.legalCount > 30) tier = [900, 2200];
      else if (info.isCapture) tier = [200, 600];
      else tier = [450, 1400];
      const pr = typeof random === 'function' ? Number(random()) : Math.random();
      const r = Number.isFinite(pr) ? Math.max(0, Math.min(1, pr)) : 0.5;
      const depthScale = Math.max(0.3, Math.min(1, Math.sqrt(remainingMs / lowThreshold)));
      targetMs = (tier[0] + (tier[1] - tier[0]) * Math.pow(r, 1.3)) * depthScale;
    } else {
      targetMs *= timePressureFactor;
    }
  }

  const pace = baseMs + 40 * incMs;
  const group = pace < 600_000 ? "b" : pace < 3_600_000 ? "r" : "c";
  const samples = enabled && !isForced && !info.givesMate && timePressureFactor >= 1
    && moveTimes[decision?.playerId]?.[group];
  const observed = samples && samples[game.fen().split(" ").slice(0,4).join(" ")];
  if (observed) {
    const historical = observed[0];
    targetMs = isCritical ? Math.max(targetMs, historical) : historical;
  }
  if (info.ply < 2) hardBudgetCap = Math.min(hardBudgetCap, 2000);
  else if (info.ply < 10 && (!isCritical || source === 'history')) hardBudgetCap = Math.min(hardBudgetCap, 3500);
  else if (info.ply < 20 && !isCritical) hardBudgetCap = Math.min(hardBudgetCap, source === 'history' ? 5500 : 3500 + (info.ply - 9) * 3500);
  const randVal = typeof random === 'function' ? Number(random()) : Math.random();
  const safeRand = Number.isFinite(randVal) ? Math.max(0, Math.min(1, randVal)) : 0.5;
  const jitter = 0.85 + safeRand * 0.30;
  targetMs *= jitter;

  const minFloor =
    enabled && Number.isFinite(remainingMs) && remainingMs < 1500
      ? Math.min(80, Math.max(25, Math.floor(remainingMs * 0.18)))
      : 120;

  let clamped = Math.max(
    Math.min(minFloor, hardBudgetCap),
    Math.min(hardBudgetCap, targetMs)
  );

  if (enabled && Number.isFinite(remainingMs) && remainingMs > 0) {
    const upperBound = Math.floor(remainingMs * 0.95);
    clamped = Math.min(clamped, upperBound);
  }

  const ms = Math.max(0, Math.round(clamped));

  let reason;
  if (isForced) {
    reason = 'Lance forçado · resposta rápida';
  } else if (enabled && timePressureFactor < 0.5) {
    reason = 'Apuro de tempo · lance econômico';
  } else if (isCritical) {
    reason = 'Posição crítica · calculando alternativas';
  } else if (isHighBook) {
    reason = info.ply < 14 ? 'Abertura conhecida · ritmo rápido' : 'Linha recorrente · ritmo firme';
  } else if (isMidBook) {
    reason = info.ply < 14 ? 'Teoria conhecida · ajuste fino' : 'Repertório familiar · escolha rápida';
  } else if (isRareBook) {
    reason = 'Pouca recorrência · avaliando desvio';
  } else if (source === 'style') {
    reason = 'Estilo do mestre · escolha de repertório';
  } else if (source === 'fallback') {
    reason = 'Lance seguro · resposta alternativa';
  } else if (info.givesMate) {
    reason = 'Mate encontrado · lance decisivo';
  } else if (info.inCheck) {
    reason = 'Em xeque · calculando defesa';
  } else if (info.isPromotion || info.promotionsCount > 0) {
    reason = 'Promoção em jogo · cálculo preciso';
  } else if (info.capturesCount >= 4 || info.checksCount >= 2 || info.isHighStakesCapture) {
    reason = 'Posição aguda · cálculo tático';
  } else if (info.legalCount >= 34) {
    reason = 'Muitas opções · avaliando planos';
  } else if (info.isCapture) {
    reason = 'Troca tática · conferindo sequência';
  } else if (info.givesCheck) {
    reason = 'Xeque tático · medindo resposta';
  } else if (info.nonKingPieces <= 6) {
    reason = 'Final técnico · cálculo preciso';
  } else {
    reason = 'Avaliando posição · plano estratégico';
  }

  if (observed) reason = `Média real · ${(observed[0] / 1000).toFixed(1).replace(".", ",")} s · ${observed[1]} registros`;
  else if (enabled) reason = "Estimativa · " + reason;
  return { ms, reason };
}

export function computeThinkDelay(game, decision = {}, options = {}) {
  return computeThinkPlan(game, decision, options).ms;
}

/**
 * Núcleo testável sem DOM (aceita relógio/timers/random injetáveis).
 */
export function createDuelClockEngine(onFlag, deps = {}) {
  const nowFn =
    typeof deps.now === 'function'
      ? deps.now
      : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
  const setIntervalFn = typeof deps.setInterval === 'function' ? deps.setInterval : (...args) => setInterval(...args);
  const clearIntervalFn = typeof deps.clearInterval === 'function' ? deps.clearInterval : id => clearInterval(id);
  const randomFn = typeof deps.random === 'function' ? deps.random : Math.random;
  const onChange = typeof deps.onChange === 'function' ? deps.onChange : null;

  let config = parseTimeControl(deps.preset ?? '0', deps.custom ?? {});
  let thinkEnabled = deps.thinkEnabled !== undefined ? Boolean(deps.thinkEnabled) : true;
  let phase = 'idle'; // 'idle' | 'running' | 'paused' | 'finished' | 'flagged'
  let activeColor = null;
  let turnStartNow = null;
  let flaggedColor = null;
  let flagFired = false;
  let intervalId = null;
  let lastReason = '';

  const time = {
    w: config.enabled ? config.baseMs : Infinity,
    b: config.enabled ? config.baseMs : Infinity
  };

  function emitChange() {
    if (onChange) onChange(getSnapshot());
  }

  function stopInterval() {
    if (intervalId !== null) {
      clearIntervalFn(intervalId);
      intervalId = null;
    }
  }

  function startInterval() {
    stopInterval();
    if (!config.enabled || phase !== 'running') return;
    intervalId = setIntervalFn(tick, TICK_INTERVAL_MS);
  }

  function lowThresholdMs() {
    if (!config.enabled || config.baseMs <= 0) return 0;
    if (config.baseMs <= 10_000) return config.baseMs * 0.35;
    return Math.min(20_000, Math.max(10_000, config.baseMs * 0.2));
  }

  function currentRemaining(color) {
    const c = color === 'w' || color === 'b' ? color : null;
    if (!c) return Infinity;
    if (!config.enabled) return Infinity;
    if (phase === 'running' && activeColor === c && turnStartNow !== null) {
      const elapsed = Math.max(0, nowFn() - turnStartNow);
      return Math.max(0, time[c] - elapsed);
    }
    return Math.max(0, time[c]);
  }

  function triggerFlag(lostColor) {
    if (flagFired) return;
    const loser = normalizeColor(lostColor, activeColor || 'w');
    time[loser] = 0;
    turnStartNow = null;
    stopInterval();
    phase = 'flagged';
    flaggedColor = loser;
    flagFired = true;
    lastReason = loser === 'w' ? 'Tempo esgotado · Brancas perderam' : 'Tempo esgotado · Pretas perderam';
    emitChange();
    if (typeof onFlag === 'function') {
      onFlag(loser);
    }
  }

  function tick() {
    if (phase !== 'running' || !config.enabled || !activeColor || turnStartNow === null) {
      stopInterval();
      return;
    }
    const rem = currentRemaining(activeColor);
    if (rem <= 0) {
      triggerFlag(activeColor);
      return;
    }
    emitChange();
  }

  function configure(next = {}) {
    if (phase !== 'idle') return false;
    if (next.preset !== undefined || next.custom !== undefined) {
      config = parseTimeControl(next.preset ?? config.mode, next.custom ?? config.custom ?? {});
      time.w = config.enabled ? config.baseMs : Infinity;
      time.b = config.enabled ? config.baseMs : Infinity;
    }
    if (next.thinkEnabled !== undefined) {
      thinkEnabled = Boolean(next.thinkEnabled);
    }
    emitChange();
    return true;
  }

  function setThinkEnabled(val) {
    thinkEnabled = Boolean(val);
    emitChange();
  }

  function getSnapshot() {
    const wMs = currentRemaining('w');
    const bMs = currentRemaining('b');
    const lowAt = lowThresholdMs();
    return {
      phase,
      enabled: config.enabled,
      configLocked: phase !== 'idle',
      activeColor,
      flaggedColor,
      thinkEnabled,
      baseMs: config.baseMs,
      incMs: config.incMs,
      pgn: formatPgnControl(config),
      remaining: { w: wMs, b: bMs },
      formatted: { w: formatClockTime(wMs), b: formatClockTime(bMs) },
      low: {
        w: config.enabled && phase !== 'idle' && wMs > 0 && wMs <= lowAt,
        b: config.enabled && phase !== 'idle' && bMs > 0 && bMs <= lowAt
      },
      reason: lastReason
    };
  }

  function start(color = 'w', nextConfig = null) {
    stopInterval();
    if (nextConfig) {
      if (nextConfig.preset !== undefined || nextConfig.custom !== undefined) {
        config = parseTimeControl(nextConfig.preset ?? config.mode, nextConfig.custom ?? {});
      }
      if (nextConfig.thinkEnabled !== undefined) {
        thinkEnabled = Boolean(nextConfig.thinkEnabled);
      }
    }

    const startSide = normalizeColor(color, 'w');
    flagFired = false;
    flaggedColor = null;
    activeColor = startSide;
    phase = 'running';
    time.w = config.enabled ? config.baseMs : Infinity;
    time.b = config.enabled ? config.baseMs : Infinity;
    turnStartNow = config.enabled ? nowFn() : null;
    lastReason = config.enabled
      ? `Relógio ${formatFriendlyControl(config.baseMs, config.incMs)} · vez das ${startSide === 'w' ? 'Brancas' : 'Pretas'}`
      : thinkEnabled
        ? 'Sem relógio · reflexão natural ativa'
        : 'Sem relógio · ritmo imediato';

    if (config.enabled) {
      startInterval();
    }
    emitChange();
  }

  function pause() {
    if (phase !== 'running') return;
    if (config.enabled && activeColor && turnStartNow !== null) {
      const elapsed = Math.max(0, nowFn() - turnStartNow);
      const nextRem = time[activeColor] - elapsed;
      if (nextRem <= 0) {
        triggerFlag(activeColor);
        return;
      }
      time[activeColor] = nextRem;
    }
    turnStartNow = null;
    stopInterval();
    phase = 'paused';
    lastReason = 'Duelo pausado · relógio congelado';
    emitChange();
  }

  function resume() {
    if (phase !== 'paused') return;
    if (config.enabled && activeColor && time[activeColor] <= 0) {
      triggerFlag(activeColor);
      return;
    }
    phase = 'running';
    turnStartNow = config.enabled ? nowFn() : null;
    lastReason = activeColor === 'w' ? 'Retomado · vez das Brancas' : 'Retomado · vez das Pretas';
    if (config.enabled) {
      startInterval();
    }
    emitChange();
  }

  function reset(nextConfig = null) {
    stopInterval();
    if (nextConfig) {
      if (nextConfig.preset !== undefined || nextConfig.custom !== undefined) {
        config = parseTimeControl(nextConfig.preset ?? config.mode, nextConfig.custom ?? {});
      }
      if (nextConfig.thinkEnabled !== undefined) {
        thinkEnabled = Boolean(nextConfig.thinkEnabled);
      }
    }
    phase = 'idle';
    activeColor = null;
    turnStartNow = null;
    flaggedColor = null;
    flagFired = false;
    time.w = config.enabled ? config.baseMs : Infinity;
    time.b = config.enabled ? config.baseMs : Infinity;
    lastReason = '';
    emitChange();
  }

  function finish() {
    if (phase === 'flagged' || phase === 'finished') {
      stopInterval();
      return;
    }
    if (phase === 'running' && config.enabled && activeColor && turnStartNow !== null) {
      const elapsed = Math.max(0, nowFn() - turnStartNow);
      time[activeColor] = Math.max(0, time[activeColor] - elapsed);
    }
    turnStartNow = null;
    stopInterval();
    phase = 'finished';
    if (!lastReason) {
      lastReason = 'Duelo encerrado';
    }
    emitChange();
  }

  function switchAfterMove(colorPlayed) {
    if (phase === 'idle' || phase === 'flagged' || flagFired || phase === 'finished') {
      return false;
    }
    if (colorPlayed !== 'w' && colorPlayed !== 'b') {
      return false;
    }

    if (!config.enabled) {
      activeColor = oppositeColor(colorPlayed);
      emitChange();
      return true;
    }

    const now = nowFn();

    if (phase === 'running' && activeColor && turnStartNow !== null) {
      const elapsed = Math.max(0, now - turnStartNow);
      const afterDebit = time[activeColor] - elapsed;
      if (afterDebit <= 0) {
        triggerFlag(activeColor);
        return false;
      }
      time[activeColor] = afterDebit;
    } else if (time[colorPlayed] <= 0) {
      triggerFlag(colorPlayed);
      return false;
    }

    // Incremento apenas para quem acabou de jogar
    time[colorPlayed] += config.incMs;
    activeColor = oppositeColor(colorPlayed);

    if (phase === 'running') {
      turnStartNow = now;
    } else {
      turnStartNow = null;
    }

    emitChange();
    return true;
  }

  function delay(game, decision = {}) {
    if (!thinkEnabled) {
      lastReason = 'Reflexão instantânea';
      emitChange();
      return 0;
    }

    const moverColor =
      typeof game?.turn === 'function'
        ? normalizeColor(game.turn(), activeColor || 'w')
        : normalizeColor(activeColor, 'w');

    const remMs = config.enabled ? currentRemaining(moverColor) : Infinity;
    const plan = computeThinkPlan(game, decision, {
      thinkEnabled,
      enabled: config.enabled,
      remainingMs: remMs,
      baseMs: config.baseMs,
      incMs: config.incMs,
      random: randomFn
    });

    lastReason = plan.reason;
    emitChange();
    return plan.ms;
  }

  function pgnControl() {
    return formatPgnControl(config);
  }

  function remaining(color) {
    return currentRemaining(color);
  }

  return {
    start,
    pause,
    resume,
    reset,
    finish,
    switchAfterMove,
    delay,
    pgnControl,
    remaining,
    configure,
    setThinkEnabled,
    getSnapshot
  };
}

function el(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') {
      node.className = val;
    } else if (key === 'textContent') {
      node.textContent = val;
    } else if (key === 'hidden' || key === 'checked' || key === 'disabled' || key === 'selected') {
      node[key] = Boolean(val);
    } else if (key === 'value') {
      node.value = String(val);
    } else {
      node.setAttribute(key, String(val));
    }
  }
  for (const child of children) {
    if (child !== undefined && child !== null) {
      node.appendChild(child);
    }
  }
  return node;
}

/**
 * Monta o painel compacto do relógio de duelo no container fornecido.
 * @param {HTMLElement|null} container
 * @param {(lostColor: 'w'|'b') => void} onFlag
 * @param {object} [deps] Dependências opcionais para testes (now, setInterval, clearInterval, random)
 */
export function mountDuelClock(container, onFlag, deps = {}) {
  const doc = container?.ownerDocument || (typeof document !== 'undefined' ? document : null);

  let panel = null;
  let timeSelect = null;
  let customRow = null;
  let minInput = null;
  let secInput = null;
  let incInput = null;
  let thinkInput = null;
  let whiteClockEl = null;
  let blackClockEl = null;
  let whiteTimeEl = null;
  let blackTimeEl = null;
  let reasonEl = null;

  function readDomConfig(syncCustomInputs = false) {
    if (!timeSelect) return null;
    const preset = timeSelect.value || '0';
    const rawCustom = {
      minutes: minInput ? minInput.value : 5,
      seconds: secInput ? secInput.value : 0,
      increment: incInput ? incInput.value : 2
    };
    if (preset === 'custom' && syncCustomInputs) {
      const norm = normalizeCustomTime(rawCustom);
      if (minInput) minInput.value = String(norm.minutes);
      if (secInput) secInput.value = String(norm.seconds);
      if (incInput) incInput.value = String(norm.increment);
    }
    return {
      preset,
      custom: rawCustom,
      thinkEnabled: thinkInput ? Boolean(thinkInput.checked) : true
    };
  }

  function defaultIdleNote(snap) {
    if (!snap.enabled) {
      return snap.thinkEnabled ? 'Sem relógio · reflexão natural ativa' : 'Sem relógio · ritmo imediato';
    }
    const label = formatFriendlyControl(snap.baseMs, snap.incMs);
    return snap.thinkEnabled ? `Pronto (${label}) · reflexão natural` : `Pronto (${label}) · ritmo imediato`;
  }

  function renderClockCard(cardEl, timeEl, color, snap) {
    if (!cardEl || !timeEl) return;
    const isActive = snap.activeColor === color && (snap.phase === 'running' || snap.phase === 'paused');
    const isLow = Boolean(snap.low[color]);
    const isFlagged = snap.flaggedColor === color;
    const isPaused = snap.phase === 'paused' && snap.activeColor === color;
    const text = snap.formatted[color];

    timeEl.textContent = text;
    cardEl.setAttribute('data-active', String(isActive && snap.phase === 'running'));
    cardEl.setAttribute('data-paused', String(isPaused));
    cardEl.setAttribute('data-low', String(isLow));
    cardEl.setAttribute('data-flagged', String(isFlagged));
    cardEl.setAttribute('data-enabled', String(snap.enabled));

    const sideLabel = color === 'w' ? 'Brancas' : 'Pretas';
    const stateDesc = isFlagged
      ? 'tempo esgotado'
      : !snap.enabled
        ? 'sem limite de tempo'
        : isPaused
          ? `${text}, pausado`
          : isActive
            ? `${text}, relógio ativo`
            : text;
    cardEl.setAttribute('aria-label', `${sideLabel}: ${stateDesc}`);
  }

  function render(snap) {
    if (!panel) return;
    panel.setAttribute('data-phase', snap.phase);
    panel.setAttribute('data-enabled', String(snap.enabled));
    panel.setAttribute('data-locked', String(snap.configLocked));

    const locked = Boolean(snap.configLocked);
    if (timeSelect) timeSelect.disabled = locked;
    if (minInput) minInput.disabled = locked;
    if (secInput) secInput.disabled = locked;
    if (incInput) incInput.disabled = locked;
    if (thinkInput) thinkInput.disabled = locked;
    if (customRow && timeSelect) {
      customRow.hidden = timeSelect.value !== 'custom';
    }

    renderClockCard(whiteClockEl, whiteTimeEl, 'w', snap);
    renderClockCard(blackClockEl, blackTimeEl, 'b', snap);

    if (reasonEl) {
      const note = snap.reason || defaultIdleNote(snap);
      reasonEl.textContent = note;
      reasonEl.title = note;
    }
  }

  const engine = createDuelClockEngine(onFlag, {
    ...deps,
    onChange: render
  });

  if (container && doc) {
    const options = TIME_PRESETS.map(p =>
      el(doc, 'option', {
        value: p.value,
        textContent: p.label,
        selected: p.value === '0'
      })
    );

    timeSelect = el(
      doc,
      'select',
      {
        id: 'duelTime',
        className: 'dc-select',
        'aria-label': 'Controle de tempo do duelo'
      },
      options
    );
    timeSelect.value = '0';

    thinkInput = el(doc, 'input', {
      id: 'duelThink',
      className: 'dc-check',
      type: 'checkbox',
      checked: true
    });

    const thinkLabel = el(
      doc,
      'label',
      {
        className: 'dc-think',
        for: 'duelThink',
        title: 'Simula pausas realistas conforme a complexidade da posição'
      },
      [
        thinkInput,
        el(doc, 'span', { className: 'dc-think-label', textContent: 'Reflexão natural' })
      ]
    );

    const configBar = el(doc, 'div', { className: 'dc-config' }, [
      el(doc, 'div', { className: 'dc-select-wrap' }, [timeSelect]),
      thinkLabel
    ]);

    minInput = el(doc, 'input', {
      id: 'duelMinutes',
      className: 'dc-input',
      type: 'number',
      min: '0',
      max: String(MAX_CUSTOM_MINUTES),
      step: '1',
      value: '5',
      inputmode: 'numeric',
      'aria-label': 'Minutos por jogador'
    });

    secInput = el(doc, 'input', {
      id: 'duelSeconds',
      className: 'dc-input',
      type: 'number',
      min: '0',
      max: String(MAX_CUSTOM_SECONDS),
      step: '1',
      value: '0',
      inputmode: 'numeric',
      'aria-label': 'Segundos por jogador'
    });

    incInput = el(doc, 'input', {
      id: 'duelIncrement',
      className: 'dc-input',
      type: 'number',
      min: '0',
      max: String(MAX_CUSTOM_INCREMENT),
      step: '1',
      value: '2',
      inputmode: 'numeric',
      'aria-label': 'Incremento em segundos por lance'
    });

    customRow = el(doc, 'div', { className: 'dc-custom', hidden: true }, [
      el(doc, 'label', { className: 'dc-field', for: 'duelMinutes' }, [
        el(doc, 'span', { className: 'dc-field-label', textContent: 'Min' }),
        minInput
      ]),
      el(doc, 'label', { className: 'dc-field', for: 'duelSeconds' }, [
        el(doc, 'span', { className: 'dc-field-label', textContent: 'Seg' }),
        secInput
      ]),
      el(doc, 'label', { className: 'dc-field', for: 'duelIncrement' }, [
        el(doc, 'span', { className: 'dc-field-label', textContent: '+Inc' }),
        incInput
      ])
    ]);

    whiteTimeEl = el(doc, 'span', { className: 'dc-time', textContent: '∞' });
    blackTimeEl = el(doc, 'span', { className: 'dc-time', textContent: '∞' });

    whiteClockEl = el(
      doc,
      'div',
      {
        id: 'duelClockWhite',
        className: 'dc-clock dc-clock-white',
        'data-color': 'w',
        'data-active': 'false',
        'data-paused': 'false',
        'data-low': 'false',
        'data-flagged': 'false',
        'data-enabled': 'false'
      },
      [
        el(doc, 'span', { className: 'dc-side' }, [
          el(doc, 'span', { className: 'dc-dot dc-dot-white', 'aria-hidden': 'true' }),
          el(doc, 'span', { className: 'dc-side-name', textContent: 'Brancas' })
        ]),
        whiteTimeEl
      ]
    );

    blackClockEl = el(
      doc,
      'div',
      {
        id: 'duelClockBlack',
        className: 'dc-clock dc-clock-black',
        'data-color': 'b',
        'data-active': 'false',
        'data-paused': 'false',
        'data-low': 'false',
        'data-flagged': 'false',
        'data-enabled': 'false'
      },
      [
        el(doc, 'span', { className: 'dc-side' }, [
          el(doc, 'span', { className: 'dc-dot dc-dot-black', 'aria-hidden': 'true' }),
          el(doc, 'span', { className: 'dc-side-name', textContent: 'Pretas' })
        ]),
        blackTimeEl
      ]
    );

    const clocksRow = el(
      doc,
      'div',
      { className: 'dc-clocks', role: 'group', 'aria-label': 'Relógios dos jogadores' },
      [whiteClockEl, blackClockEl]
    );

    reasonEl = el(doc, 'div', {
      className: 'dc-reason',
      role: 'status',
      'aria-live': 'polite'
    });

    panel = el(
      doc,
      'section',
      {
        className: 'dc-panel',
        'aria-label': 'Relógio e reflexão do duelo'
      },
      [configBar, customRow, clocksRow, reasonEl]
    );

    if (typeof container.replaceChildren === 'function') {
      container.replaceChildren(panel);
    } else {
      container.innerHTML = '';
      container.appendChild(panel);
    }

    const syncFromControls = (clampInputs = false) => {
      if (customRow && timeSelect) {
        customRow.hidden = timeSelect.value !== 'custom';
      }
      const next = readDomConfig(clampInputs);
      if (next) engine.configure(next);
    };

    timeSelect.addEventListener('change', () => syncFromControls(true));
    thinkInput.addEventListener('change', () => {
      engine.setThinkEnabled(Boolean(thinkInput.checked));
    });
    for (const inp of [minInput, secInput, incInput]) {
      inp.addEventListener('input', () => syncFromControls(false));
      inp.addEventListener('change', () => syncFromControls(inp === secInput));
    }

    render(engine.getSnapshot());
  }

  return {
    start(color = 'w') {
      const domCfg = readDomConfig(true);
      engine.start(color, domCfg);
    },
    pause() {
      engine.pause();
    },
    resume() {
      engine.resume();
    },
    reset() {
      const domCfg = readDomConfig(true);
      engine.reset(domCfg);
    },
    finish() {
      engine.finish();
    },
    switchAfterMove(colorPlayed) {
      return engine.switchAfterMove(colorPlayed);
    },
    delay(game, decision) {
      if (thinkInput) {
        const liveChecked = Boolean(thinkInput.checked);
        if (liveChecked !== engine.getSnapshot().thinkEnabled) {
          engine.setThinkEnabled(liveChecked);
        }
      }
      return engine.delay(game, decision);
    },
    pgnControl() {
      if (engine.getSnapshot().phase === 'idle') {
        const domCfg = readDomConfig(false);
        if (domCfg) {
          return formatPgnControl(parseTimeControl(domCfg.preset, domCfg.custom));
        }
      }
      return engine.pgnControl();
    },
    remaining(color) {
      return engine.remaining(color);
    }
  };
}
