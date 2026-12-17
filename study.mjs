import { today, dueTasks } from './spacing.mjs';
import lessons from './lessons.json' with { type: 'json' };
import extra from './extra.json' with { type: 'json' };

export const ALL_LESSONS = lessons.concat(extra);
export const MODULE_NAMES = ['Primeiros passos', 'Tática essencial', 'Defesa', 'Finais', 'De pretas'];

export const ACADEMY_TRACKS = [
  {
    id: 'fundamentos',
    title: 'Trilha 1 · Fundamentos',
    level: 'Iniciante',
    summary: 'Centro, movimento das peças, roque e como defender o rei.',
    lessonIndexes: [0, 1, 2, 3, 8, 9, 10, 11]
  },
  {
    id: 'ataque',
    title: 'Trilha 2 · Tática e Pretas',
    level: 'Essencial',
    summary: 'Garfos, mates básicos e respostas seguras jogando de pretas.',
    lessonIndexes: [4, 5, 6, 7, 16, 17, 18, 19]
  },
  {
    id: 'finais',
    title: 'Trilha 3 · Finais',
    level: 'Conversão',
    summary: 'Rei ativo, corrida de peões, promoção e mate com torre.',
    lessonIndexes: [12, 13, 14, 15]
  }
];

export function trackForLesson(index) {
  return ACADEMY_TRACKS.find(t => t.lessonIndexes.includes(index)) || ACADEMY_TRACKS[0];
}

const PIECE_PT = {
  p: ['o', 'peão'],
  n: ['o', 'cavalo'],
  b: ['o', 'bispo'],
  r: ['a', 'torre'],
  q: ['a', 'dama'],
  k: ['o', 'rei']
};

export function describeEvalForBeginner(cp, playerSide = 'w') {
  if (!Number.isFinite(cp)) return '';
  if (Math.abs(cp) > 9000) {
    const winner = cp > 0 ? 'brancas' : 'pretas';
    const yours = (cp > 0 && playerSide === 'w') || (cp < 0 && playerSide === 'b');
    return yours ? `Xeque-mate forçado a seu favor (${winner}).` : `Sequência de xeque-mate para as ${winner}.`;
  }
  const abs = Math.abs(cp);
  if (abs < 45) return 'Posição equilibrada para os dois lados.';
  const leader = cp > 0 ? 'brancas' : 'pretas';
  const yours = (cp > 0 && playerSide === 'w') || (cp < 0 && playerSide === 'b');
  const who = yours ? `você (${leader})` : `as ${leader}`;
  if (abs < 140) return `Leve vantagem para ${who}.`;
  if (abs < 320) return `Vantagem clara para ${who}.`;
  return `Vantagem decisiva para ${who}.`;
}

export function explainMoveForBeginner({ move, result, currScore, bestAlt, reply, isPlayerMove, playerSide = 'w' }) {
  if (!move) {
    return {
      headline: 'Posição inicial da partida',
      body: 'Use as setas ← e → ou clique em Maior erro para revisar os momentos que mais influenciaram o resultado.',
      evalNote: 'Posição equilibrada para os dois lados.'
    };
  }
  const [art, pieceName] = PIECE_PT[move.piece] || ['a', 'peça'];
  const actor = isPlayerMove ? `Você jogou ${art} ${pieceName}` : `O adversário jogou ${art} ${pieceName}`;
  const evalNote = describeEvalForBeginner(currScore, playerSide);

  if (!result) {
    return {
      headline: 'Analisando o lance',
      body: `${actor} de ${move.from} para ${move.to}. Aguarde o Stockfish terminar a leitura da posição.`,
      evalNote
    };
  }

  const label = result.label;
  let altNote = '';
  if (bestAlt && bestAlt.lan !== move.lan) {
    const [aArt, aPiece] = PIECE_PT[bestAlt.piece] || ['a', 'peça'];
    if (bestAlt.san.endsWith('#')) {
      altNote = `Em vez disso, ${bestAlt.san} (${aPiece} de ${bestAlt.from} para ${bestAlt.to}) dava xeque-mate imediato.`;
    } else if (bestAlt.san.startsWith('O-O')) {
      altNote = `O roque (${bestAlt.san}) era mais seguro para proteger o rei e ativar a torre.`;
    } else if (bestAlt.captured) {
      const [cArt, cPiece] = PIECE_PT[bestAlt.captured] || ['a', 'peça'];
      altNote = `A sugestão ${bestAlt.san} (${aPiece} de ${bestAlt.from} para ${bestAlt.to}) capturava ${cArt} ${cPiece} e mantinha o controle.`;
    } else if (bestAlt.san.endsWith('+')) {
      altNote = `A alternativa ${bestAlt.san} (${aPiece} de ${bestAlt.from} para ${bestAlt.to}) criava um xeque forte para ganhar tempo.`;
    } else {
      altNote = `A sugestão ${bestAlt.san} levava ${aArt} ${aPiece} de ${bestAlt.from} para ${bestAlt.to}, deixando sua posição mais firme.`;
    }
  }

  if (move.san.endsWith('#')) {
    return {
      headline: 'Fim de jogo com xeque-mate',
      body: `${actor} em ${move.to} e fechou todas as saídas do rei.`,
      evalNote
    };
  }

  if (label === 'Lance de livro') {
    return {
      headline: 'Lance clássico de abertura',
      body: `${actor} para ${move.to}, seguindo uma ideia conhecida de abertura para disputar espaço e desenvolver peças.`,
      evalNote
    };
  }

  if (label === 'Genial' || label === 'Grande lance' || label === 'Melhor lance') {
    const bonus = move.san.startsWith('O-O')
      ? 'O roque protegeu o rei e conectou as torres.'
      : move.captured
        ? 'A captura trouxe ganho real para sua posição.'
        : 'Foi a escolha mais precisa que o motor encontrou aqui.';
    return {
      headline: label === 'Genial' ? 'Sacrifício brilhante' : label === 'Grande lance' ? 'Lance decisivo' : 'Escolha de primeira linha',
      body: `${actor} para ${move.to}. ${bonus}`,
      evalNote
    };
  }

  if (label === 'Excelente' || label === 'Bom') {
    return {
      headline: 'Lance sólido e seguro',
      body: `${actor} para ${move.to}, mantendo a posição sob controle sem abrir grandes fraquezas.`,
      evalNote
    };
  }

  if (label === 'Chance perdida') {
    return {
      headline: 'Oportunidade deixada passar',
      body: `${actor} para ${move.to}, mas havia uma jogada bem mais forte disponível. ${altNote || 'Antes de mover, confira sempre xeques e capturas forçadas.'}`,
      evalNote
    };
  }

  // Imprecisão, Erro, Erro grave
  let danger = '';
  if (reply) {
    if (reply.san.endsWith('#')) {
      danger = `Isso permitiu xeque-mate imediato com ${reply.san}.`;
    } else if (reply.captured) {
      const [rArt, rPiece] = PIECE_PT[reply.captured] || ['a', 'peça'];
      danger = `Depois disso, o adversário consegue capturar ${rArt} ${rPiece} com ${reply.san}.`;
    } else if (reply.san.endsWith('+')) {
      danger = `Isso abriu espaço para um xeque incômodo (${reply.san}).`;
    }
  }
  const intro = label === 'Erro grave'
    ? `${actor} para ${move.to}, mas o lance custou caro na posição.`
    : label === 'Erro'
      ? `${actor} para ${move.to}, perdendo parte importante da vantagem ou segurança.`
      : `${actor} para ${move.to}, um lance um pouco passivo nesta posição.`;

  return {
    headline: label === 'Erro grave' ? 'Momento crítico para revisar' : label === 'Erro' ? 'Ponto de atenção' : 'Pequeno ajuste possível',
    body: [intro, danger, altNote].filter(Boolean).join(' '),
    evalNote
  };
}

const STORAGE_KEY = 'studyPlan';

const THEME_TIPS = {
  'Garfo': 'Busque um lance (muitas vezes de cavalo, dama ou peão) que ataque duas peças ou o rei e outra peça ao mesmo tempo.',
  'Defesa': 'Identifique primeiro qual é a ameaça imediata do adversário: mate, captura de peça ou ganho de material.',
  'Peça solta': 'Examine as peças adversárias sem defensores ou protegidas apenas uma vez antes de escolher seu lance.',
  'Cravada': 'Procure peças alinhadas na mesma coluna, fileira ou diagonal com o rei ou a dama atrás.',
  'Espeto': 'Ataque a peça mais valiosa da linha para forçá-la a sair e expor a peça logo atrás.',
  'Mate em 1': 'Verifique todos os xeques disponíveis e confira quais casas de fuga do rei ficam bloqueadas.',
  'Mate em 2': 'Comece pelos xeques forçados que limitam o rei adversário a apenas uma ou duas respostas.',
  'Mate em 3': 'Calcule a sequência de xeques em cadeia: cada lance deve impedir o adversário de respirar ou defender.',
  'Final': 'Nos finais, o rei vira peça ativa: aproxime-o do centro, apoie peões passados e calcule a corrida de promoção.',
  'Meio-jogo': 'Combine desenvolvimento com segurança do rei e cheque sempre xeques, capturas e peças sobrecarregadas.',
  'Tática': 'Siga a ordem de cálculo: primeiro xeques, depois capturas e por fim ameaças diretas.'
};

export function didacticThemeTip(theme = '') {
  if (!theme) return THEME_TIPS['Tática'];
  if (THEME_TIPS[theme]) return THEME_TIPS[theme];
  if (theme.startsWith('Revisão')) {
    return 'Posição de uma partida sua: relembre a ameaça que passou despercebida e procure o lance que mantém sua posição segura ou ativa.';
  }
  if (theme.includes('Encontre')) {
    return 'Compare as peças soltas e possíveis xeques antes de mover; o melhor lance evita a perda que ocorreu na partida.';
  }
  return 'Observe a posição com calma: verifique xeques, capturas e peças desprotegidas antes de jogar.';
}

// Guaranteed free of square coordinates ([a-h][1-8]) so automated hint coordinate parsing stays exact.
export function didacticMoveHint(game, uci) {
  if (!game || !uci || uci.length < 4) return 'Observe a peça mais ativa para criar ameaça direta.';
  try {
    const clone = new game.constructor(game.fen());
    const pieceNames = { p: ['o', 'peão'], n: ['o', 'cavalo'], b: ['o', 'bispo'], r: ['a', 'torre'], q: ['a', 'dama'], k: ['o', 'rei'] };
    const move = clone.move(uci);
    if (!move) return 'Procure o lance mais forçado da posição.';
    const [art, actor] = pieceNames[move.piece] || ['a', 'peça'];
    const Art = art.toUpperCase();
    if (clone.isCheckmate()) return `${Art} ${actor} aplica xeque-mate imediato.`;
    if (move.promotion) return 'Avance o peão para promover e ganhar vantagem decisiva.';
    if (clone.inCheck() && move.captured) return `${Art} ${actor} captura com xeque, ganhando tempo sobre o rei.`;
    if (clone.inCheck()) return `Use ${art} ${actor} para dar xeque e restringir a resposta adversária.`;
    if (move.captured) {
      const [tArt, target] = pieceNames[move.captured] || ['a', 'peça'];
      return `Capture ${tArt} ${target} ${tArt === 'a' ? 'adversária' : 'adversário'} com ${art} ${actor}.`;
    }
    if (move.san.startsWith('O-O')) return 'Faça o roque para proteger o rei e ativar a torre.';
    return `Ative ${art} ${actor} para melhorar o controle e responder às ameaças.`;
  } catch {
    return 'Procure o lance que combina atividade e segurança.';
  }
}

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

export function readStudyState(day = today()) {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { raw = {}; }
  const isSameDay = raw.day === day;
  const history = raw.history && typeof raw.history === 'object' ? { ...raw.history } : {};
  let streak = Number(raw.streak || 0);
  const lastCompletedDay = Number(raw.lastCompletedDay || 0);
  if (lastCompletedDay && day - lastCompletedDay > 1) streak = 0;
  const errorFens = isSameDay && Array.isArray(raw.errorFens)
    ? [...new Set(raw.errorFens.filter(f => typeof f === 'string' && f))]
    : [];
  const tacticFens = isSameDay && Array.isArray(raw.tacticFens)
    ? [...new Set(raw.tacticFens.filter(f => typeof f === 'string' && f))]
    : [];

  return {
    day,
    streak,
    lastCompletedDay,
    lessonsToday: isSameDay ? Number(raw.lessonsToday || 0) : 0,
    tacticsToday: isSameDay ? Math.max(Number(raw.tacticsToday || 0), tacticFens.length) : 0,
    errorsToday: isSameDay ? Math.max(Number(raw.errorsToday || 0), errorFens.length) : 0,
    reviewsToday: isSameDay ? Number(raw.reviewsToday || 0) : 0,
    errorFens,
    tacticFens,
    step3Done: isSameDay ? Boolean(raw.step3Done) : false,
    lastTheme: String(raw.lastTheme || ''),
    history
  };
}

function saveStudyState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function countCompletedLessons() {
  let count = 0;
  let nextIndex = -1;
  for (let i = 0; i < ALL_LESSONS.length; i++) {
    if (localStorage['lesson' + i] === '1') count++;
    else if (nextIndex === -1) nextIndex = i;
  }
  return { count, total: ALL_LESSONS.length, nextIndex };
}

export function buildDailyPlan({ rating = Number(localStorage.rating || 800), historyList, missed, intervals, day = today() } = {}) {
  const state = readStudyState(day);
  const games = historyList || (() => { try { return JSON.parse(localStorage.games || '[]'); } catch { return []; } })();
  const queue = missed || (() => { try { return JSON.parse(localStorage.missed || '{}'); } catch { return {}; } })();
  const records = intervals || (() => { try { return JSON.parse(localStorage.intervals || '{}'); } catch { return {}; } })();
  const due = dueTasks(queue, records, day);
  const lessonInfo = countCompletedLessons();
  const tacticRating = Number(localStorage.tacticRating || 600);

  // Step 1: Academia
  const hasNextLesson = lessonInfo.nextIndex !== -1;
  const targetLessonIdx = hasNextLesson ? lessonInfo.nextIndex : 0;
  const lessonEntry = ALL_LESSONS[targetLessonIdx];
  const moduleName = MODULE_NAMES[Math.floor(targetLessonIdx / 4)] || 'Academia';
  const step1Done = state.lessonsToday >= 1;
  const step1 = {
    id: 'lesson',
    kind: 'lesson',
    badge: 'Academia',
    title: hasNextLesson ? `Aula: ${lessonEntry[0]}` : 'Revisar um conceito na Academia',
    detail: hasNextLesson
      ? `${moduleName} · ${lessonInfo.count}/${lessonInfo.total} concluídas. Tema: ${lessonEntry[6]}.`
      : `Todas as ${lessonInfo.total} aulas concluídas! Reforce qualquer módulo ou pratique um tema.`,
    actionLabel: step1Done ? 'Continuar aulas' : (hasNextLesson ? 'Abrir aula' : 'Abrir Academia'),
    progress: Math.min(state.lessonsToday, 1),
    target: 1,
    done: step1Done,
    lessonIndex: targetLessonIdx,
    theme: lessonEntry[6]
  };

  // Step 2: Táticas
  const tacticsTarget = 3;
  const step2Done = state.tacticsToday >= tacticsTarget;
  const focusTheme = hasNextLesson ? lessonEntry[6] : (state.lastTheme || 'Tática');
  const step2 = {
    id: 'tactics',
    kind: 'tactics',
    badge: 'Táticas',
    title: `Resolver ${tacticsTarget} exercícios táticos`,
    detail: `Faixa atual: ${tacticRating} pontos. Foco sugerido: ${focusTheme}.`,
    actionLabel: step2Done ? 'Praticar mais' : 'Treinar táticas',
    progress: Math.min(state.tacticsToday, tacticsTarget),
    target: tacticsTarget,
    done: step2Done,
    theme: focusTheme
  };

  // Step 3: Meus erros ou Conexão pós-jogo
  const unreviewedGame = games.find(g => g && g.accuracy == null && g.pgn);
  let step3;
  if (due.length > 0) {
    const errTarget = Math.min(2, due.length + state.errorsToday);
    const done = state.step3Done || (errTarget > 0 && state.errorsToday >= errTarget);
    const progress = done ? errTarget : Math.min(state.errorsToday, errTarget);
    step3 = {
      id: 'errors',
      kind: 'errors',
      badge: 'Meus erros',
      title: `Corrigir ${errTarget} ${errTarget === 1 ? 'erro salvo' : 'erros salvos'}`,
      detail: `${due.length} ${due.length === 1 ? 'posição aguarda' : 'posições aguardam'} revisão espaçada hoje.`,
      actionLabel: done ? 'Revisar mais erros' : 'Treinar meus erros',
      progress,
      target: errTarget,
      done,
      dueCount: due.length
    };
  } else if (unreviewedGame) {
    const done = state.step3Done || state.reviewsToday >= 1 || state.errorsToday >= 1;
    step3 = {
      id: 'review',
      kind: 'review',
      badge: 'Pós-jogo',
      title: 'Revisar sua partida recente',
      detail: 'Abra a revisão automática para encontrar lances críticos e alimentar Meus erros.',
      actionLabel: done ? 'Ver outra revisão' : 'Revisar partida',
      progress: done ? 1 : 0,
      target: 1,
      done,
      game: unreviewedGame
    };
  } else {
    const done = state.step3Done || state.reviewsToday >= 1 || state.errorsToday >= 1;
    const savedTotal = Object.keys(queue).length;
    step3 = {
      id: 'match',
      kind: 'match',
      badge: 'Prática',
      title: savedTotal ? 'Meus erros em dia · Jogue e revise' : 'Jogar e revisar 1 partida',
      detail: savedTotal
        ? `Você tem ${savedTotal} posições agendadas para os próximos dias. Uma nova partida traz novos aprendizados.`
        : `Dispute uma partida na faixa de ${rating} e revise ao final para criar seu caderno de erros.`,
      actionLabel: 'Escolher adversário',
      progress: done ? 1 : 0,
      target: 1,
      done
    };
  }

  const steps = [step1, step2, step3];
  const completedCount = steps.filter(s => s.done).length;

  return {
    day,
    steps,
    completedCount,
    totalCount: steps.length,
    percent: Math.round((completedCount / steps.length) * 100),
    streak: state.streak,
    allDone: completedCount === steps.length,
    nextStep: steps.find(s => !s.done) || steps[0],
    lessonProgress: lessonInfo,
    dueErrors: due.length,
    tacticRating,
    rating
  };
}

export function recordStudyActivity(kind, meta = {}, day = today()) {
  const state = readStudyState(day);
  if (kind === 'lesson') {
    state.lessonsToday += 1;
  } else if (kind === 'tactic') {
    if (meta.fen) {
      if (!state.tacticFens.includes(meta.fen)) {
        state.tacticFens.push(meta.fen);
        state.tacticsToday += 1;
      }
    } else {
      state.tacticsToday += 1;
    }
  } else if (kind === 'error') {
    if (meta.fen) {
      if (!state.errorFens.includes(meta.fen)) {
        state.errorFens.push(meta.fen);
        state.errorsToday += 1;
      }
    } else {
      state.errorsToday += 1;
    }
  } else if (kind === 'review') {
    const due = dueTasks(readJson('missed', {}), readJson('intervals', {}), day);
    const addedMistakes = Math.max(0, Number(meta.mistakes || 0));
    if (due.length <= addedMistakes) state.step3Done = true;
    state.reviewsToday += 1;
  }
  if (meta.theme) state.lastTheme = meta.theme;

  saveStudyState(state);
  const plan = buildDailyPlan({ day });
  if (plan.steps[2]?.done) state.step3Done = true;
  state.history[String(day)] = { done: plan.completedCount, total: plan.totalCount };

  if (plan.allDone && state.lastCompletedDay !== day) {
    state.streak = state.lastCompletedDay === day - 1 ? state.streak + 1 : 1;
    state.lastCompletedDay = day;
  }
  saveStudyState(state);

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('study-updated', { detail: { kind, meta } }));
  }
  return buildDailyPlan({ day });
}

export function recommendPostGameAction({ phases = [], mistakesCount = 0, accuracy = null, opening = '' } = {}) {
  const [openAcc, midAcc, endAcc] = phases;
  let lessonIndex = 4; // Tática essencial (default)
  let focusTitle = 'Reforçar visão tática';
  let explanation = 'Treine reconhecer peças soltas, garfos e xeques antes de confirmar cada lance.';

  const phaseScores = [
    { name: 'abertura', val: openAcc, lesson: 0, title: 'Reforçar princípios de abertura', exp: 'Na abertura, priorize controlar o centro, desenvolver cavalos e bispos e fazer o roque cedo.' },
    { name: 'meio-jogo', val: midAcc, lesson: 8, title: 'Melhorar defesa e segurança', exp: 'No meio-jogo, confira sempre o que o adversário ameaça antes de iniciar seu próprio plano.' },
    { name: 'final', val: endAcc, lesson: 12, title: 'Praticar técnica de finais', exp: 'Nos finais, ative o rei rapidamente e apoie seus peões passados com precisão.' }
  ].filter(p => Number.isFinite(p.val));

  if (phaseScores.length) {
    phaseScores.sort((a, b) => a.val - b.val);
    const weakest = phaseScores[0];
    if (weakest.val < 82) {
      lessonIndex = weakest.lesson;
      focusTitle = weakest.title;
      explanation = weakest.exp;
    }
  }

  // Prefer the next pending lesson inside that module when available
  const modStart = lessonIndex - (lessonIndex % 4);
  for (let i = modStart; i < modStart + 4; i++) {
    if (localStorage['lesson' + i] !== '1') {
      lessonIndex = i;
      break;
    }
  }

  const lesson = ALL_LESSONS[lessonIndex] || ALL_LESSONS[0];
  const summaryLine = mistakesCount > 0
    ? `${mistakesCount} ${mistakesCount === 1 ? 'posição crítica foi salva' : 'posições críticas foram salvas'} em Meus erros.`
    : (accuracy != null && accuracy >= 85
      ? `Partida muito consistente (${accuracy}% de precisão), sem erros graves para corrigir.`
      : 'Nenhum erro relevante registrado nesta partida.');

  return {
    lessonIndex,
    lessonTitle: lesson[0],
    moduleName: MODULE_NAMES[Math.floor(lessonIndex / 4)] || 'Academia',
    focusTitle,
    explanation,
    summaryLine,
    opening
  };
}

export function openDailyPlan({ rating, historyList, onOpenLesson, onOpenTactics, onOpenErrors, onOpenReview, onOpenBots }) {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  const plan = buildDailyPlan({ rating, historyList });

  const weekDays = [];
  const state = readStudyState(plan.day);
  for (let offset = 6; offset >= 0; offset--) {
    const d = plan.day - offset;
    const rec = state.history[String(d)];
    const full = rec && rec.done >= rec.total;
    const partial = rec && rec.done > 0 && !full;
    weekDays.push({
      today: offset === 0,
      status: full ? 'full' : partial ? 'partial' : 'empty',
      label: offset === 0 ? 'Hoje' : `-${offset}d`
    });
  }

  content.innerHTML = `
    <div id="dailyPlan">
      <div class="plan-head">
        <div>
          <span class="eyebrow">Aprendizado guiado · offline</span>
          <h2>Roteiro diário</h2>
          <p class="plan-sub">Três passos práticos montados a partir das suas aulas, táticas e erros recentes.</p>
        </div>
        <div class="plan-metrics">
          <div class="plan-stat"><span>Hoje</span><strong>${plan.completedCount}/${plan.totalCount}</strong></div>
          <div class="plan-stat"><span>Sequência</span><strong>${plan.streak} ${plan.streak === 1 ? 'dia' : 'dias'}</strong></div>
        </div>
      </div>

      <div class="plan-progress-wrap">
        <div class="plan-progress-bar" role="progressbar" aria-valuenow="${plan.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso do roteiro diário">
          <span style="width:${plan.percent}%"></span>
        </div>
        <div class="plan-week" aria-label="Últimos 7 dias">
          ${weekDays.map(d => `<span class="week-dot ${d.status}${d.today ? ' is-today' : ''}" title="${d.label}"><em></em><small>${d.label}</small></span>`).join('')}
        </div>
      </div>

      <div id="planSteps" class="plan-steps"></div>

      <div class="plan-tip">
        <strong>Dica de estudo</strong>
        <p>${didacticThemeTip(plan.nextStep?.theme)}</p>
      </div>
    </div>
  `;

  const stepsBox = document.getElementById('planSteps');
  for (const step of plan.steps) {
    const card = document.createElement('div');
    card.className = 'plan-card' + (step.done ? ' done' : '');
    card.dataset.step = step.id;
    const pct = Math.round((step.progress / Math.max(1, step.target)) * 100);
    card.innerHTML = `
      <div class="plan-card-main">
        <div class="plan-card-top">
          <span class="plan-badge">${step.badge}</span>
          <span class="plan-ratio">${step.done ? '✓ Concluído' : `${step.progress}/${step.target}`}</span>
        </div>
        <h3>${step.title}</h3>
        <p>${step.detail}</p>
        <div class="mini-bar"><span style="width:${pct}%"></span></div>
      </div>
      <button type="button" class="plan-action ${step.done ? '' : 'primary'}" data-action="${step.kind}">${step.actionLabel}</button>
    `;
    card.querySelector('button').onclick = () => {
      modal.close();
      if (step.kind === 'lesson' && onOpenLesson) onOpenLesson(step.lessonIndex);
      else if (step.kind === 'tactics' && onOpenTactics) onOpenTactics();
      else if (step.kind === 'errors' && onOpenErrors) onOpenErrors();
      else if (step.kind === 'review' && onOpenReview) onOpenReview(step.game);
      else if (step.kind === 'match' && onOpenBots) onOpenBots();
    };
    stepsBox.append(card);
  }

  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
