const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Chess } = require('chess.js');

/**
 * Relógio falso determinístico e sem dependências de DOM para testar
 * descontos de tempo, pausas, incremento, apuro e limpeza de intervalos.
 */
function createFakeClock(startMs = 10_000) {
  let current = startMs;
  let nextId = 1;
  const intervals = new Map();

  function setIntervalFake(fn, delayMs) {
    const id = nextId++;
    const step = Math.max(1, Number(delayMs) || 1);
    intervals.set(id, { fn, step, nextAt: current + step });
    return id;
  }

  function clearIntervalFake(id) {
    intervals.delete(id);
  }

  function advance(ms) {
    const target = current + Math.max(0, ms);
    while (true) {
      let earliest = null;
      for (const [id, item] of intervals.entries()) {
        if (item.nextAt <= target && (!earliest || item.nextAt < earliest.nextAt)) {
          earliest = { id, ...item };
        }
      }
      if (!earliest) break;
      current = earliest.nextAt;
      const entry = intervals.get(earliest.id);
      if (entry) {
        entry.nextAt += entry.step;
        entry.fn();
      }
    }
    current = target;
  }

  function jumpWithoutTicks(ms) {
    current += Math.max(0, ms);
  }

  return {
    now: () => current,
    setInterval: setIntervalFake,
    clearInterval: clearIntervalFake,
    advance,
    jumpWithoutTicks,
    activeIntervals: () => intervals.size
  };
}

/**
 * Stub mínimo de DOM em memória (sem dependências externas) para testar
 * a montagem e o bloqueio de controles em mountDuelClock.
 */
function createMiniDom() {
  const doc = {
    createElement(tag) {
      const listeners = new Map();
      const attrs = new Map();
      const node = {
        tagName: String(tag).toUpperCase(),
        ownerDocument: doc,
        children: [],
        className: '',
        textContent: '',
        value: '',
        hidden: false,
        checked: false,
        disabled: false,
        selected: false,
        title: '',
        get id() {
          return attrs.get('id') || '';
        },
        set id(v) {
          attrs.set('id', String(v));
        },
        setAttribute(k, v) {
          attrs.set(k, String(v));
        },
        getAttribute(k) {
          return attrs.has(k) ? attrs.get(k) : null;
        },
        appendChild(child) {
          this.children.push(child);
          return child;
        },
        replaceChildren(...nodes) {
          this.children = [...nodes];
        },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        dispatch(type) {
          for (const fn of listeners.get(type) || []) {
            fn({ target: this });
          }
        }
      };
      return node;
    }
  };

  function findById(root, id) {
    if (!root) return null;
    if (root.id === id) return root;
    for (const child of root.children || []) {
      const found = findById(child, id);
      if (found) return found;
    }
    return null;
  }

  function findByClass(root, cls) {
    if (!root) return null;
    if (String(root.className || '').split(/\s+/).includes(cls)) return root;
    for (const child of root.children || []) {
      const found = findByClass(child, cls);
      if (found) return found;
    }
    return null;
  }

  return { doc, container: doc.createElement('div'), findById, findByClass };
}

async function run() {
  const mod = await import(pathToFileURL(path.join(__dirname, 'duel-clock.mjs')).href);
  const {
    mountDuelClock,
    createDuelClockEngine,
    parseTimeControl,
    normalizeCustomTime,
    formatPgnControl,
    formatClockTime,
    computeThinkDelay
  } = mod;

  // 1. Presets, validação customizada (mínimo 1s) e formatação PGN / relógio
  assert.equal(formatPgnControl(parseTimeControl('0')), '-');
  assert.equal(formatPgnControl(parseTimeControl('1+0')), '60+0');
  assert.equal(formatPgnControl(parseTimeControl('3+2')), '180+2');
  assert.equal(formatPgnControl(parseTimeControl('5+0')), '300+0');
  assert.equal(formatPgnControl(parseTimeControl('10+0')), '600+0');
  assert.equal(formatPgnControl(parseTimeControl('15+10')), '900+10');

  const minCustom = normalizeCustomTime({ minutes: 0, seconds: 0, increment: -5 });
  assert.equal(minCustom.baseSec, 1, 'Tempo personalizado deve garantir mínimo de 1 segundo');
  assert.equal(minCustom.baseMs, 1000);
  assert.equal(minCustom.incSec, 0);
  assert.equal(formatPgnControl(parseTimeControl('custom', { minutes: 0, seconds: 0, increment: 0 })), '1+0');

  const clampedCustom = normalizeCustomTime({ minutes: 999, seconds: 99, increment: 999 });
  assert.equal(clampedCustom.minutes, 180);
  assert.equal(clampedCustom.seconds, 59);
  assert.equal(clampedCustom.increment, 60);

  assert.equal(formatClockTime(Infinity), '∞');
  assert.equal(formatClockTime(180_000), '03:00');
  assert.equal(formatClockTime(20_000), '00:20');
  assert.equal(formatClockTime(19_950), '00:20');
  assert.equal(formatClockTime(19_890), '00:19.9');
  assert.equal(formatClockTime(50), '00:00.1');
  assert.equal(formatClockTime(0), '00:00.0');
  assert.equal(formatClockTime(3_661_000), '1:01:01');

  // 2. Débito de tempo, incremento exclusivo para quem jogou e troca de lado
  {
    const fake = createFakeClock();
    const flags = [];
    const clock = createDuelClockEngine(c => flags.push(c), {
      ...fake,
      preset: '3+2',
      random: () => 0.5
    });

    assert.equal(clock.pgnControl(), '180+2');
    clock.start('w');
    assert.equal(fake.activeIntervals(), 1);
    assert.equal(clock.remaining('w'), 180_000);
    assert.equal(clock.remaining('b'), 180_000);

    fake.advance(4_500);
    assert.equal(clock.remaining('w'), 175_500);
    assert.equal(clock.remaining('b'), 180_000);

    // Brancas jogam: debitam 4.5s e ganham +2s; Pretas NÃO recebem incremento
    assert.equal(clock.switchAfterMove('w'), true);
    assert.equal(clock.remaining('w'), 177_500);
    assert.equal(clock.remaining('b'), 180_000);

    fake.advance(3_000);
    assert.equal(clock.remaining('w'), 177_500);
    assert.equal(clock.remaining('b'), 177_000);

    // Pretas jogam: debitam 3s e ganham +2s; Brancas permanecem inalteradas
    assert.equal(clock.switchAfterMove('b'), true);
    assert.equal(clock.remaining('b'), 179_000);
    assert.equal(clock.remaining('w'), 177_500);
    assert.equal(flags.length, 0);

    clock.finish();
    assert.equal(fake.activeIntervals(), 0, 'finish deve limpar intervalo');
  }

  // 3. Pausa (inclusive com motor pensando) e retomada no mesmo lado
  {
    const fake = createFakeClock();
    const flags = [];
    const clock = createDuelClockEngine(c => flags.push(c), {
      ...fake,
      preset: '3+2',
      random: () => 0.5
    });

    clock.start('w');
    fake.advance(2_000);
    assert.equal(clock.remaining('w'), 178_000);

    clock.pause();
    assert.equal(fake.activeIntervals(), 0, 'pause deve limpar intervalo');

    // Simula motor demorando 60s durante pausa: relógio permanece congelado
    fake.advance(60_000);
    assert.equal(clock.remaining('w'), 178_000);
    assert.equal(clock.remaining('b'), 180_000);
    assert.equal(flags.length, 0);

    // pause idempotente
    clock.pause();
    assert.equal(clock.remaining('w'), 178_000);

    // resume reativa o MESMO lado ('w')
    clock.resume();
    assert.equal(fake.activeIntervals(), 1);
    fake.advance(1_500);
    assert.equal(clock.remaining('w'), 176_500);
    assert.equal(clock.remaining('b'), 180_000);

    // resume idempotente enquanto já está rodando
    clock.resume();
    assert.equal(fake.activeIntervals(), 1);

    assert.equal(clock.switchAfterMove('w'), true);
    assert.equal(clock.remaining('w'), 178_500);
    assert.equal(clock.remaining('b'), 180_000);

    clock.reset();
    assert.equal(fake.activeIntervals(), 0, 'reset deve limpar intervalo');
    assert.equal(clock.remaining('w'), 180_000);
    assert.equal(clock.remaining('b'), 180_000);
  }

  // 4. Expiração via intervalo (motor pendente): onFlag uma única vez, sem lances após flag
  {
    const fake = createFakeClock();
    const flags = [];
    const clock = createDuelClockEngine(c => flags.push(c), {
      ...fake,
      preset: 'custom',
      custom: { minutes: 0, seconds: 2, increment: 1 },
      random: () => 0.5
    });

    assert.equal(clock.pgnControl(), '2+1');
    clock.start('w');
    fake.advance(2_500);

    assert.deepEqual(flags, ['w'], 'onFlag deve disparar exatamente uma vez para o lado que perdeu');
    assert.equal(clock.remaining('w'), 0);
    assert.equal(clock.remaining('b'), 2_000);
    assert.equal(fake.activeIntervals(), 0, 'intervalo deve ser limpo ao expirar');

    // Mais tempo passando não deve disparar novamente
    fake.advance(10_000);
    assert.deepEqual(flags, ['w']);

    // Motor pendente termina depois do flag e tenta registrar lance: bloqueado e sem incremento
    assert.equal(clock.switchAfterMove('w'), false);
    assert.equal(clock.remaining('w'), 0);
    assert.deepEqual(flags, ['w']);

    // resume não revive partida expirada
    clock.resume();
    assert.equal(fake.activeIntervals(), 0);
    assert.equal(clock.remaining('w'), 0);

    // reset permite novo duelo limpo e novo flag
    clock.reset();
    assert.equal(clock.remaining('w'), 2_000);
    clock.start('b');
    fake.advance(2_100);
    assert.deepEqual(flags, ['w', 'b']);
  }

  // 5. Expiração detectada direto em switchAfterMove antes do próximo tick
  {
    const fake = createFakeClock();
    const flags = [];
    const clock = createDuelClockEngine(c => flags.push(c), {
      ...fake,
      preset: 'custom',
      custom: { minutes: 0, seconds: 2, increment: 3 },
      random: () => 0.5
    });

    clock.start('b');
    fake.jumpWithoutTicks(2_050);
    const ok = clock.switchAfterMove('b');

    assert.equal(ok, false, 'switchAfterMove deve retornar false quando tempo já expirou');
    assert.deepEqual(flags, ['b']);
    assert.equal(clock.remaining('b'), 0, 'Quem expirou não deve receber incremento');
    assert.equal(fake.activeIntervals(), 0);
  }

  // 6. finish() congela relógio e impede flag ou lances posteriores
  {
    const fake = createFakeClock();
    const flags = [];
    const clock = createDuelClockEngine(c => flags.push(c), {
      ...fake,
      preset: 'custom',
      custom: { minutes: 0, seconds: 5, increment: 0 }
    });

    clock.start('w');
    fake.advance(1_200);
    clock.finish();
    assert.equal(fake.activeIntervals(), 0);
    assert.equal(clock.remaining('w'), 3_800);

    fake.advance(30_000);
    assert.equal(clock.remaining('w'), 3_800);
    assert.equal(flags.length, 0);
    assert.equal(clock.switchAfterMove('w'), false);
    clock.resume();
    assert.equal(fake.activeIntervals(), 0);
  }

  // 7. Modo Sem relógio: remaining === Infinity, pgn === '-', mas reflexão continua ativa
  {
    const fake = createFakeClock();
    const flags = [];
    const clock = createDuelClockEngine(c => flags.push(c), {
      ...fake,
      preset: '0',
      thinkEnabled: true,
      random: () => 0.5
    });

    assert.equal(clock.pgnControl(), '-');
    assert.equal(clock.remaining('w'), Infinity);
    assert.equal(clock.remaining('b'), Infinity);

    clock.start('w');
    assert.equal(fake.activeIntervals(), 0, 'Sem relógio não deve criar intervalo');
    assert.equal(clock.switchAfterMove('w'), true);

    const startGame = new Chess();
    const dOpen = clock.delay(startGame, { move: 'e2e4', source: 'history', count: 120, total: 200, games: 200 });
    assert(dOpen >= 150 && dOpen < 900, `Esperava reflexão rápida na abertura sem relógio, obtido ${dOpen}`);

    clock.setThinkEnabled(false);
    assert.equal(
      clock.delay(startGame, { move: 'e2e4', source: 'engine' }),
      0,
      'Reflexão desligada deve retornar 0'
    );
    assert.equal(flags.length, 0);
  }

  // 8. Modelo de reflexão realista (delay): forçado < abertura < calma < aguda, recorrência, apuro, jitter e teto
  {
    // Posição com exatamente 1 lance legal (Kh1-h2)
    const forcedGame = new Chess('8/8/8/8/8/5k2/8/r6K w - - 0 50');
    assert.equal(forcedGame.moves().length, 1, 'Sanity check: posição forçada tem exatamente 1 lance legal');

    // Abertura conhecida
    const openingGame = new Chess();

    // Meio-jogo calmo
    const quietGame = new Chess('r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8');

    // Posição aguda: muitas capturas, xeques e opções táticas (Bxf7+, Qxf7+, Qxh7+, Nxf7, Nxh7)
    const sharpGame = new Chess('r1bq1rk1/ppp2ppp/2n2n2/2b1p1NQ/2B1P3/2N5/PPP2PPP/R1B2RK1 w - - 4 10');

    // Posição em xeque com escolhas (Rxf2 ou Kh1)
    const checkGame = new Chess('r1bq1rk1/ppp2ppp/2n2n2/2b1p1N1/2B1P3/2N5/PPP2qPP/R1BQ1RK1 w - - 0 11');
    assert.equal(checkGame.inCheck(), true, 'Sanity check: Brancas em xeque');

    const baseOpts = {
      thinkEnabled: true,
      enabled: true,
      baseMs: 180_000,
      incMs: 2_000,
      remainingMs: 170_000,
      random: () => 0.5
    };

    const dForced = computeThinkDelay(forcedGame, { move: 'h1h2', source: 'forced' }, baseOpts);
    const dKnownBook = computeThinkDelay(
      openingGame,
      { move: 'e2e4', source: 'history', count: 140, total: 200, games: 200 },
      baseOpts
    );
    const dRareBook = computeThinkDelay(
      quietGame,
      { move: 'a2a3', source: 'history', count: 1, total: 2, games: 2 },
      baseOpts
    );
    const dQuietEngine = computeThinkDelay(quietGame, { move: 'a2a3', source: 'engine' }, baseOpts);
    const dCheckEngine = computeThinkDelay(checkGame, { move: 'f1f2', source: 'engine' }, baseOpts);
    const dSharpEngine = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, baseOpts);

    assert(dForced < dKnownBook, `Forçado (${dForced}) deve ser menor que abertura conhecida (${dKnownBook})`);
    assert(dKnownBook < dQuietEngine, `Abertura conhecida (${dKnownBook}) deve ser menor que motor em meio-jogo (${dQuietEngine})`);
    assert(dKnownBook < dRareBook, `Abertura recorrente (${dKnownBook}) deve ser menor que pouca recorrência (${dRareBook})`);
    assert(dQuietEngine < dCheckEngine, `Posição em xeque (${dCheckEngine}) deve refletir mais que calma (${dQuietEngine})`);
    assert(dQuietEngine < dSharpEngine, `Posição aguda (${dSharpEngine}) deve refletir mais que calma (${dQuietEngine})`);

    // Economia em apuro de tempo
    const dNormal = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, remainingMs: 170_000 });
    const dLow = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, remainingMs: 15_000 });
    const dCritical = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, remainingMs: 4_000 });
    const dExtreme = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, remainingMs: 900 });

    assert(dLow < dNormal, `Apuro moderado (${dLow}) deve economizar frente ao normal (${dNormal})`);
    assert(dCritical < dLow, `Apuro crítico (${dCritical}) deve economizar frente ao moderado (${dLow})`);
    assert(dExtreme < dCritical, `Apuro extremo (${dExtreme}) deve economizar ainda mais (${dCritical})`);
    assert(dExtreme <= 250 && dExtreme < 900, `Apuro extremo (${dExtreme}) não pode arriscar flag imediato`);

    // Jitter orgânico com sementes distintas
    const dJitterLow = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, random: () => 0.0 });
    const dJitterHigh = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, random: () => 1.0 });
    assert(dJitterLow < dJitterHigh, `Jitter deve variar resultado (${dJitterLow} < ${dJitterHigh})`);
    const ratio = dJitterHigh / dJitterLow;
    assert(ratio > 1.2 && ratio < 1.5, `Banda de jitter esperada ~1.35, obtido ${ratio.toFixed(2)}`);

    // Teto máximo para evitar travas mesmo em 15+10 com jitter máximo
    const dClassicCap = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, {
      thinkEnabled: true,
      enabled: true,
      baseMs: 900_000,
      incMs: 10_000,
      remainingMs: 900_000,
      random: () => 1.0
    });
    assert(dClassicCap <= 5500, `Delay deve respeitar teto anti-trava (<= 5500ms), obtido ${dClassicCap}`);

    const classicOpts = { ...baseOpts, baseMs: 5_400_000, remainingMs: 5_400_000, incMs: 30_000 };
    const critical = { move: 'c4f7', source: 'engine', critical: true, gapCp: 220 };

    const dClassicCritical = computeThinkDelay(sharpGame, critical, classicOpts);
    const dBlitzCritical = computeThinkDelay(sharpGame, critical, baseOpts);
    assert(dClassicCritical > 5500, `Reflexão crítica no clássico (${dClassicCritical}) deve exceder 5500ms`);
    assert(dClassicCritical > dBlitzCritical, `Reflexão crítica no clássico (${dClassicCritical}) > blitz crítico (${dBlitzCritical})`);

    const dClassicNormal = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, classicOpts);
    assert(dClassicCritical > dClassicNormal, `Reflexão crítica no clássico (${dClassicCritical}) > clássico sem alerta (${dClassicNormal})`);

    const dGapOnly = computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine', gapCp: 220 }, classicOpts);
    assert(dGapOnly > dClassicNormal, `gapCp sozinho (${dGapOnly}) deve adicionar tempo vs normal (${dClassicNormal})`);

    const dExtremeClassic = computeThinkDelay(sharpGame, critical, { ...classicOpts, remainingMs: 900 });
    assert(dExtremeClassic < 250, `Apuro extremo clássico (${dExtremeClassic}) deve ser < 250ms`);

    const opts120 = { ...baseOpts, baseMs: 7_200_000, remainingMs: 7_200_000, incMs: 30_000 };
    const opts90 = { ...baseOpts, baseMs: 5_400_000, remainingMs: 5_400_000, incMs: 30_000 };
    const d120 = computeThinkDelay(sharpGame, critical, opts120);
    const d90 = computeThinkDelay(sharpGame, critical, opts90);
    assert(d120 > d90, `120+30 (${d120}) deve ser maior que 90+30 (${d90})`);

    const dForcedCritical = computeThinkDelay(forcedGame, { move: 'h1h2', source: 'engine', critical: true, gapCp: 220 }, classicOpts);
    assert(dForcedCritical < 1000, `Lance forçado com critical/gapCp (${dForcedCritical}) deve permanecer < 1000ms`);

    const dOpening = computeThinkDelay(openingGame, { move: 'e2e4', source: 'history', count: 140, total: 200 }, classicOpts);
    assert(dOpening < 1500, `Lance de livro (${dOpening}) deve ser < 1500ms`);

    for (const playerId of ["carlsen", "supi", "fischer"]) {
      const opening = mod.computeThinkPlan(openingGame, { playerId, source: "engine" }, opts120);
      assert(opening.ms <= 2000);
      assert.match(opening.reason, playerId === "fischer" ? /Estimativa/ : /Média real/);
      const pressure = { ...baseOpts, remainingMs: 15_000 };
      const rushed = mod.computeThinkPlan(openingGame, { playerId, source: "engine" }, pressure);
      assert.match(rushed.reason, /^Estimativa/);
      assert.equal(rushed.ms, computeThinkDelay(openingGame, { source: "engine" }, pressure));
      const reply = new Chess(); reply.move("e4");
      assert(computeThinkDelay(reply, { playerId, source: "style" }, classicOpts) <= 2000);
      reply.move("e5");
      assert(computeThinkDelay(reply, { playerId, source: "history", count: 1 }, classicOpts) <= 3500);
    }
    assert(mod.TIME_PRESETS.some(p => p.value === '90+30'), 'TIME_PRESETS deve incluir 90+30 (5400+30)');
    assert(mod.TIME_PRESETS.some(p => p.value === '120+30'), 'TIME_PRESETS deve incluir 120+30 (7200+30)');
    const tc90 = mod.parseTimeControl('90+30');
    const tc120 = mod.parseTimeControl('120+30');
    assert.equal(mod.formatPgnControl(tc90), '5400+30', 'formatPgnControl(parseTimeControl("90+30")) === "5400+30"');
    assert.equal(mod.formatPgnControl(tc120), '7200+30', 'formatPgnControl(parseTimeControl("120+30")) === "7200+30"');

    // Preserve old 15+10 and disabled tests (already present above)

    // Reflexão desligada retorna 0 em qualquer posição
    assert.equal(
      computeThinkDelay(sharpGame, { move: 'c4f7', source: 'engine' }, { ...baseOpts, thinkEnabled: false }),
      0
    );
  }

  // 9. Contrato exato de mountDuelClock + controles DOM + bloqueio/desbloqueio
  {
    const fake = createFakeClock();
    const { container, findById, findByClass } = createMiniDom();
    const flags = [];

    const api = mountDuelClock(container, c => flags.push(c), {
      ...fake,
      random: () => 0.5
    });

    const expectedMethods = [
      'start',
      'pause',
      'resume',
      'reset',
      'finish',
      'switchAfterMove',
      'delay',
      'pgnControl',
      'remaining'
    ];
    for (const m of expectedMethods) {
      assert.equal(typeof api[m], 'function', `Método ausente na API: ${m}`);
    }

    const sel = findById(container, 'duelTime');
    const minEl = findById(container, 'duelMinutes');
    const secEl = findById(container, 'duelSeconds');
    const incEl = findById(container, 'duelIncrement');
    const thinkEl = findById(container, 'duelThink');
    const whiteEl = findById(container, 'duelClockWhite');
    const blackEl = findById(container, 'duelClockBlack');
    const customBox = findByClass(container, 'dc-custom');

    assert(sel && minEl && secEl && incEl && thinkEl && whiteEl && blackEl && customBox, 'Todos os IDs esperados devem existir');
    assert.equal(sel.value, '0', 'Sem relógio deve ser default');
    assert.equal(thinkEl.checked, true, '#duelThink deve vir habilitado por padrão');
    assert.equal(customBox.hidden, true, 'Inputs customizados devem iniciar ocultos');
    assert.equal(api.pgnControl(), '-');
    assert.equal(api.remaining('w'), Infinity);

    // Selecionar custom revela inputs numéricos e impõe mínimo de 1s
    sel.value = 'custom';
    sel.dispatch('change');
    assert.equal(customBox.hidden, false, 'value=custom deve revelar inputs customizados');

    minEl.value = '0';
    secEl.value = '0';
    incEl.value = '2';
    secEl.dispatch('change');
    assert.equal(secEl.value, '1', 'Mínimo de 1 segundo deve ser aplicado');
    assert.equal(api.pgnControl(), '1+2');

    // start lê controles, bloqueia configuração e ativa relógio
    api.start('w');
    assert.equal(sel.disabled, true);
    assert.equal(minEl.disabled, true);
    assert.equal(secEl.disabled, true);
    assert.equal(incEl.disabled, true);
    assert.equal(thinkEl.disabled, true);
    assert.equal(whiteEl.getAttribute('data-active'), 'true');
    assert.equal(blackEl.getAttribute('data-active'), 'false');
    assert.equal(api.remaining('w'), 1_000);

    fake.advance(400);
    assert.equal(api.switchAfterMove('w'), true);
    assert.equal(api.remaining('w'), 2_600); // 1000 - 400 + 2000
    assert.equal(api.remaining('b'), 1_000);
    assert.equal(whiteEl.getAttribute('data-active'), 'false');
    assert.equal(blackEl.getAttribute('data-active'), 'true');

    // Desligar #duelThink faz delay retornar 0
    thinkEl.checked = false;
    assert.equal(api.delay(new Chess(), { move: 'e7e5', source: 'engine' }), 0);

    // reset libera edição de configuração e limpa estado
    api.reset();
    assert.equal(sel.disabled, false);
    assert.equal(minEl.disabled, false);
    assert.equal(secEl.disabled, false);
    assert.equal(incEl.disabled, false);
    assert.equal(thinkEl.disabled, false);
    assert.equal(fake.activeIntervals(), 0);
    assert.equal(flags.length, 0);
  }

  console.log('duel-clock-test.cjs: todos os testes passaram.');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
