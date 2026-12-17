const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DAY_MS = 86400000;

async function runUnitTests() {
  const model = await import(pathToFileURL(path.join(__dirname, 'insights-model.mjs')).href);
  const { buildInsightsModel, esc, parseOpening, reconstructRatingTimeline } = model;

  const NOW = Date.UTC(2026, 11, 17, 15, 0, 0);
  const bots = [
    ['Pingo', 400],
    ['Luna', 800],
    ['Bento', 1200],
    ['<script>alert(1)</script>', 950]
  ];

  // 1. Escaping / XSS safety
  assert.equal(
    esc('<img src=x onerror="alert(1)">\'&'),
    '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&#39;&amp;'
  );

  // 2. Opening parser
  const op1 = parseOpening('C50 · Abertura Italiana · Giuoco Piano');
  assert.equal(op1.eco, 'C50');
  assert.equal(op1.family, 'Abertura Italiana');
  assert.equal(op1.variant, 'Giuoco Piano');
  assert.equal(op1.mentorQuery, 'C50');
  assert.equal(parseOpening('Posição inicial'), null);
  assert.equal(parseOpening(''), null);
  assert.equal(parseOpening(null), null);

  // 3. Empty state
  const emptyReport = buildInsightsModel({ bots, historyList: [], rating: 800, now: NOW });
  assert.equal(emptyReport.totalAllGames, 0);
  assert.equal(emptyReport.summary.total, 0);
  assert.equal(emptyReport.summary.winRate, null);
  assert.equal(emptyReport.summary.scoreRate, null);
  assert.equal(emptyReport.summary.avgAccuracy, null);
  assert.equal(emptyReport.ratingSeries.points.length, 0);
  assert.equal(emptyReport.nextTraining.kind, 'empty');
  assert.equal(emptyReport.nextTraining.primaryAction.type, 'play');

  // 4. Known dataset: W/D/L, score rate (0.5 draw), valid-only accuracy, chronological rating, filters
  const knownGames = [
    // Newest first (app.mjs unshift order)
    {
      cause: '',
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5',
      bot: 1,
      side: 'w',
      score: 1,
      assisted: false,
      date: NOW - 2 * DAY_MS,
      delta: 15,
      accuracy: 80,
      opening: 'C50 · Abertura Italiana · Giuoco Piano',
      insights: {
        phases: [84, 62, null],
        counts: { 'Genial': 1, 'Melhor lance': 5, 'Bom': 6, 'Erro': 1, 'Erro grave': 0 },
        mistakes: 1,
        count: 13
      }
    },
    {
      cause: 'desistência',
      pgn: '1. e4 c5',
      bot: 2,
      side: 'b',
      score: 0.5,
      assisted: true, // training game -> delta 0
      date: NOW - 4 * DAY_MS,
      delta: 0,
      accuracy: null, // absence must NEVER become 0
      opening: 'B20 · Defesa Siciliana'
    },
    {
      cause: '',
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6',
      bot: 1,
      side: 'w',
      score: 0,
      assisted: false,
      date: NOW - 12 * DAY_MS,
      delta: -10,
      accuracy: 90,
      opening: 'C50 · Abertura Italiana · Giuoco Pianissimo',
      insights: {
        phases: [80, 60, 72],
        counts: { 'Grande lance': 2, 'Excelente': 4, 'Imprecisão': 2, 'Erro': 1, 'Chance perdida': 1, 'Erro grave': 1 },
        mistakes: 3,
        count: 11
      }
    },
    {
      cause: '',
      pgn: '1. d4 d5',
      bot: 2,
      side: 'b',
      score: 1,
      assisted: false,
      date: NOW - 20 * DAY_MS,
      delta: 20,
      accuracy: undefined, // absence must NEVER become 0
      opening: 'Posição inicial' // must be ignored as unidentified
    },
    {
      cause: '',
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5',
      bot: 0,
      side: 'w',
      score: 0,
      assisted: false,
      date: NOW - 45 * DAY_MS,
      delta: 5,
      accuracy: 70,
      opening: 'C50 · Abertura Italiana',
      insights: {
        phases: [76, 58, null],
        counts: { 'Lance de livro': 3, 'Bom': 5, 'Erro grave': 2 },
        mistakes: 2,
        count: 10
      }
    }
  ];

  // Reconstruct rating timeline from currentRating = 825
  const timeline = reconstructRatingTimeline(knownGames, 825, bots);
  assert.deepEqual(
    timeline.map(t => [t.ratingBefore, t.ratingAfter]),
    [
      [810, 825], // +15
      [810, 810], // training (0)
      [820, 810], // -10
      [800, 820], // +20
      [795, 800]  // +5
    ]
  );

  // All period / all mode
  const allReport = buildInsightsModel({ bots, historyList: knownGames, rating: 825, period: 'all', mode: 'all', now: NOW });
  assert.equal(allReport.summary.total, 5);
  assert.equal(allReport.summary.wins, 2);
  assert.equal(allReport.summary.draws, 1);
  assert.equal(allReport.summary.losses, 2);
  assert.equal(allReport.summary.winRate, 40); // 2/5 = 40%
  assert.equal(allReport.summary.scoreRate, 50); // (2 + 0.5)/5 = 50%
  assert.equal(allReport.summary.accuracySample, 3); // only 80, 90, 70
  assert.equal(allReport.summary.avgAccuracy, 80);
  assert.equal(allReport.summary.netDelta, 30); // +15 -10 +20 +5
  assert.equal(allReport.summary.ratedCount, 4);
  assert.equal(allReport.summary.trainingCount, 1);

  // Chronological rating points
  assert.deepEqual(allReport.ratingSeries.points.map(p => p.rating), [795, 800, 820, 810, 825]);
  assert.equal(allReport.ratingSeries.ratedSample, 4);
  assert.equal(allReport.ratingSeries.startRating, 795);
  assert.equal(allReport.ratingSeries.endRating, 825);
  assert.equal(allReport.ratingSeries.netDelta, 30);
  assert.equal(allReport.ratingSeries.peakPoint.rating, 825);

  // Period 30 days (excludes 45d game)
  const report30 = buildInsightsModel({ bots, historyList: knownGames, rating: 825, period: '30', mode: 'all', now: NOW });
  assert.equal(report30.summary.total, 4);
  assert.deepEqual(report30.ratingSeries.points.map(p => p.rating), [800, 820, 810, 825]);
  assert.equal(report30.ratingSeries.netDelta, 25);

  // Period 7 days (2 games: 1 rated + 1 training)
  const report7 = buildInsightsModel({ bots, historyList: knownGames, rating: 825, period: '7', mode: 'all', now: NOW });
  assert.equal(report7.summary.total, 2);
  assert.deepEqual(report7.ratingSeries.points.map(p => p.rating), [810, 825]);
  assert.equal(report7.ratingSeries.netDelta, 15);

  // Mode: training only -> must NOT invent rating curve
  const trainingReport = buildInsightsModel({ bots, historyList: knownGames, rating: 825, period: 'all', mode: 'training', now: NOW });
  assert.equal(trainingReport.summary.total, 1);
  assert.equal(trainingReport.ratingSeries.isTrainingOnly, true);
  assert.equal(trainingReport.ratingSeries.points.length, 0);
  assert.equal(trainingReport.summary.avgAccuracy, null);

  // Mode: rated only
  const ratedReport = buildInsightsModel({ bots, historyList: knownGames, rating: 825, period: 'all', mode: 'rated', now: NOW });
  assert.equal(ratedReport.summary.total, 4);
  assert.equal(ratedReport.summary.trainingCount, 0);

  // By color
  assert.equal(allReport.byColor.w.total, 3);
  assert.equal(allReport.byColor.w.wins, 1);
  assert.equal(allReport.byColor.w.losses, 2);
  assert.equal(allReport.byColor.w.lowSample, false);
  assert.equal(allReport.byColor.b.total, 2);
  assert.equal(allReport.byColor.b.wins, 1);
  assert.equal(allReport.byColor.b.draws, 1);
  assert.equal(allReport.byColor.b.scoreRate, 75);
  assert.equal(allReport.byColor.b.avgAccuracy, null);
  assert.equal(allReport.byColor.b.lowSample, true);

  // Openings grouping by ECO + family + color
  assert.equal(allReport.openings.identifiedGames, 4);
  assert.equal(allReport.openings.unidentifiedGames, 1); // 'Posição inicial'
  const c50White = allReport.openings.rows.find(r => r.eco === 'C50' && r.side === 'w');
  assert(c50White, 'C50 de Brancas deveria estar agrupada');
  assert.equal(c50White.games, 3);
  assert.equal(c50White.wins, 1);
  assert.equal(c50White.losses, 2);
  assert.equal(Math.round(c50White.scoreRate), 33);
  assert.equal(c50White.avgAccuracy, 80);
  assert.equal(c50White.lowSample, false);
  assert.equal(c50White.mentorQuery, 'C50');

  // Phases (nulls NEVER counted as 0)
  assert.equal(allReport.phases.list[0].sample, 3);
  assert.equal(allReport.phases.list[0].rounded, 80); // (84+80+76)/3
  assert.equal(allReport.phases.list[1].sample, 3);
  assert.equal(allReport.phases.list[1].rounded, 60); // (62+60+58)/3
  assert.equal(allReport.phases.list[2].sample, 1);
  assert.equal(allReport.phases.list[2].rounded, 72);
  assert.equal(allReport.phases.list[2].lowSample, true);
  assert.equal(allReport.phases.weakest.index, 1); // Middlegame (60 vs 80, both sample >= 3)

  // Move patterns from .insights.counts
  assert.equal(allReport.movePatterns.sample, 3);
  assert.equal(allReport.movePatterns.brilliantTotal, 1);
  assert.equal(allReport.movePatterns.blundersTotal, 3); // 0 + 1 + 2
  assert.equal(allReport.movePatterns.totalMistakes, 6); // 1 + 3 + 2
  assert.equal(allReport.movePatterns.mistakesPerGame, 2);

  // 5. Explicit zero accuracy vs null absence
  const zeroAccReport = buildInsightsModel({
    bots,
    historyList: [
      { pgn: '1. f3 e5 2. g4 Qh4#', bot: 0, side: 'w', score: 0, assisted: false, date: NOW, delta: -16, accuracy: 0 },
      { pgn: '1. e4 e5', bot: 0, side: 'w', score: 1, assisted: false, date: NOW - DAY_MS, delta: 16, accuracy: 80 },
      { pgn: '1. d4 d5', bot: 0, side: 'w', score: 1, assisted: false, date: NOW - 2 * DAY_MS, delta: 16, accuracy: null }
    ],
    rating: 816,
    now: NOW
  });
  assert.equal(zeroAccReport.summary.accuracySample, 2);
  assert.equal(zeroAccReport.summary.avgAccuracy, 40);

  // 6. Recommendation scenarios ("Seu próximo treino")
  // 6a. Legacy games without .insights -> suggest reviewing a specific match via onReview(entry)
  const legacyEntry = { pgn: '1. e4 e5', bot: 1, side: 'w', score: 0, assisted: false, date: NOW, delta: -12, accuracy: 65, opening: 'C50 · Abertura Italiana' };
  const legacyReport = buildInsightsModel({ bots, historyList: [legacyEntry], rating: 788, now: NOW });
  assert.equal(legacyReport.nextTraining.kind, 'unlock-insights');
  assert.equal(legacyReport.nextTraining.primaryAction.type, 'review');
  assert.equal(legacyReport.nextTraining.primaryAction.entry, legacyEntry);

  // 6b. Weak opening with >= 3 games -> openMentor({ query: 'C50', color: 'w' })
  assert.equal(allReport.nextTraining.kind, 'opening');
  assert.equal(allReport.nextTraining.primaryAction.type, 'mentor');
  assert.equal(allReport.nextTraining.primaryAction.query, 'C50');
  assert.equal(allReport.nextTraining.primaryAction.color, 'w');

  // 6c. Due errors + high error pattern -> #errors
  const errorsReport = buildInsightsModel({ bots, historyList: knownGames, rating: 825, dueErrorsCount: 4, now: NOW });
  assert.equal(errorsReport.nextTraining.kind, 'errors');
  assert.equal(errorsReport.nextTraining.primaryAction.type, 'errors');

  // 6d. Weak middlegame (no weak opening, no due errors) -> #puzzles
  const midWeakGames = [0, 1, 2].map(i => ({
    pgn: '1. d4 d5 2. c4 e6',
    bot: 1,
    side: 'w',
    score: 1,
    assisted: false,
    date: NOW - i * DAY_MS,
    delta: 10,
    accuracy: 74,
    opening: 'D30 · Gambito da Dama Recusado',
    insights: {
      phases: [88, 56, 82],
      counts: { 'Melhor lance': 6, 'Bom': 8, 'Chance perdida': 2, 'Erro': 1 },
      mistakes: 1,
      count: 17
    }
  }));
  const midReport = buildInsightsModel({ bots, historyList: midWeakGames, rating: 830, dueErrorsCount: 0, now: NOW });
  assert.equal(midReport.nextTraining.kind, 'phase-middlegame');
  assert.equal(midReport.nextTraining.primaryAction.type, 'puzzles');

  // 6e. Small sample (2 reviewed games) -> no false phase/opening conclusion
  const tinyReport = buildInsightsModel({ bots, historyList: midWeakGames.slice(0, 2), rating: 820, dueErrorsCount: 0, now: NOW });
  assert.equal(tinyReport.phases.weakest, null);
  assert.equal(tinyReport.nextTraining.kind, 'small-sample');

  // 7. Regression: peakPoint includes start point when peak occurs at start (single loss delta -12, rating 788)
  const singleLossReport = buildInsightsModel({
    bots,
    historyList: [
      { pgn: '1. e4 e5', bot: 1, side: 'w', score: 0, assisted: false, date: NOW, delta: -12 }
    ],
    rating: 788,
    now: NOW
  });
  assert.equal(singleLossReport.ratingSeries.peakPoint.rating, 800);
  assert.equal(singleLossReport.ratingSeries.maxRating, 800);

  console.log('UNIT OK');
}

async function runElectronTest() {
  const { _electron } = require('playwright');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-insights-'));
  const app = await _electron.launch({
    executablePath: process.env.ROQUE_BIN,
    args: ['--user-data-dir=' + profile, ...(process.env.ROQUE_BIN ? [] : ['.'])]
  });

  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    p.setDefaultTimeout(14000);

    await p.waitForLoadState('load');
    await p.waitForSelector('#homeView', { state: 'visible' });

    const now = Date.now();
    const seededGames = [
      {
        cause: '',
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6',
        bot: 1,
        side: 'w',
        score: 1,
        assisted: false,
        date: now - 1 * DAY_MS,
        delta: 16,
        accuracy: 86,
        opening: 'C50 · Abertura Italiana · Giuoco Piano',
        insights: {
          phases: [88, 72, null],
          counts: { 'Genial': 1, 'Grande lance': 1, 'Melhor lance': 6, 'Bom': 4, 'Imprecisão': 1, 'Erro': 1, 'Erro grave': 0 },
          mistakes: 1,
          count: 14
        }
      },
      {
        cause: '',
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6',
        bot: 1,
        side: 'w',
        score: 0,
        assisted: false,
        date: now - 2 * DAY_MS,
        delta: -12,
        accuracy: 68,
        opening: 'C50 · Abertura Italiana · Dois Cavalos',
        insights: {
          phases: [70, 58, 66],
          counts: { 'Melhor lance': 4, 'Bom': 5, 'Erro': 2, 'Erro grave': 1 },
          mistakes: 3,
          count: 12
        }
      },
      {
        cause: '',
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5',
        bot: 2,
        side: 'w',
        score: 0,
        assisted: false,
        date: now - 15 * DAY_MS,
        delta: -8,
        accuracy: 64,
        opening: 'C50 · Abertura Italiana',
        insights: {
          phases: [66, 54, null],
          counts: { 'Bom': 6, 'Chance perdida': 1, 'Erro': 1, 'Erro grave': 1 },
          mistakes: 3,
          count: 9
        }
      },
      {
        cause: 'treino',
        pgn: '1. e4 c5 2. Nf3 d6',
        bot: 0,
        side: 'b',
        score: 0.5,
        assisted: true,
        date: now - 3 * DAY_MS,
        delta: 0,
        accuracy: null,
        opening: 'B50 · Defesa Siciliana <img src=x onerror="window.__xssFired=true">'
      }
    ];

    // Semear localStorage e recarregar para refletir também em integrações nativas do app.mjs
    await p.evaluate(({ games }) => {
      localStorage.rating = '840';
      localStorage.games = JSON.stringify(games);
      localStorage.missed = JSON.stringify({});
    }, { games: seededGames });
    await p.reload();
    await p.waitForLoadState('load');
    await p.waitForSelector('#homeView', { state: 'visible' });

    const wiredNative = await p.evaluate(async () => {
      window.__xssFired = false;
      window.__reviewedEntries = [];

      if (!document.querySelector('link[href$="insights.css"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'insights.css';
        document.head.appendChild(link);
        await new Promise(resolve => { link.onload = resolve; link.onerror = resolve; });
      }

      const existing = document.getElementById('insights');
      if (existing) return true;

      const { openInsights } = await import('./insights.mjs');
      const { BASE_BOTS } = await import('./bots.mjs');
      const btn = document.createElement('button');
      btn.id = 'insights';
      btn.type = 'button';
      btn.textContent = 'Estatísticas';
      document.querySelector('header nav')?.appendChild(btn);
      btn.onclick = () => openInsights({
        bots: BASE_BOTS,
        historyList: JSON.parse(localStorage.games || '[]'),
        rating: Number(localStorage.rating || 800),
        onReview: entry => { window.__reviewedEntries.push(entry); }
      });
      return false;
    });

    console.log('Modo #insights:', wiredNative ? 'integração nativa' : 'harness temporário');

    // 1. Abrir via #insights
    await p.click('#insights');
    await p.waitForSelector('#insightsPanel');
    await p.waitForSelector('#insightsNextTraining');
    await p.waitForSelector('svg.ins-rating-svg polyline.ins-line');
    assert((await p.locator('svg.ins-rating-svg circle.ins-dot').count()) >= 2, 'Gráfico SVG deveria ter pontos');

    // Verificar ausência de XSS
    const xssCheck = await p.evaluate(() => ({
      fired: Boolean(window.__xssFired),
      imgs: document.querySelectorAll('#insightsPanel img, #insightsPanel script').length
    }));
    assert.equal(xssCheck.fired, false, 'XSS disparado!');
    assert.equal(xssCheck.imgs, 0, 'Elemento injetado encontrado no painel');

    // 2. Filtros preservados ao trocar abas
    await p.click('#insightsPanel [data-ins-period="7"]');
    await p.click('#insightsPanel [data-ins-mode="rated"]');
    assert.equal(await p.locator('#insightsPanel [data-ins-period="7"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#insightsPanel [data-ins-mode="rated"]').getAttribute('aria-pressed'), 'true');

    await p.click('#insightsPanel [data-ins-tab="openings"]');
    assert.equal(await p.locator('#insightsPanel [data-ins-period="7"]').getAttribute('aria-pressed'), 'true', 'Filtro período deveria persistir ao ir para Aberturas');
    assert.equal(await p.locator('#insightsPanel [data-ins-mode="rated"]').getAttribute('aria-pressed'), 'true', 'Filtro tipo deveria persistir ao ir para Aberturas');

    await p.click('#insightsPanel [data-ins-tab="phases"]');
    assert.equal(await p.locator('#insightsPanel [data-ins-period="7"]').getAttribute('aria-pressed'), 'true', 'Filtro período deveria persistir ao ir para Fases e erros');
    assert.equal(await p.locator('#insightsPanel [data-ins-mode="rated"]').getAttribute('aria-pressed'), 'true', 'Filtro tipo deveria persistir ao ir para Fases e erros');
    assert.match(await p.textContent('#insightsBody'), /Genial|Capivarada|Abertura/);

    // Voltar para Tudo / Todas e checar abertura com XSS escapado + ação direta ECO -> Mentor
    await p.click('#insightsPanel [data-ins-period="all"]');
    await p.click('#insightsPanel [data-ins-mode="all"]');
    await p.click('#insightsPanel [data-ins-tab="openings"]');
    const openingsText = await p.textContent('#insightsBody');
    assert.match(openingsText, /C50/);
    assert.match(openingsText, /Abertura Italiana/);
    assert.match(openingsText, /<img src=x/); // Escapado como texto visível!
    assert.equal(await p.evaluate(() => document.querySelectorAll('#insightsPanel img').length), 0);

    // 3. Responsividade em 940x720 (Névoa e Escuro)
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setContentSize(940, 720);
    });
    await p.waitForTimeout(160);

    for (const theme of ['cafe', 'dark']) {
      await p.evaluate(t => {
        if (t === 'dark') document.documentElement.setAttribute('data-ui-theme', 'dark');
        else document.documentElement.removeAttribute('data-ui-theme');
      }, theme);
      await p.waitForTimeout(80);
      const metrics = await p.evaluate(() => {
        const panel = document.getElementById('insightsPanel');
        const body = document.getElementById('insightsBody');
        const closeRect = document.getElementById('close').getBoundingClientRect();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          panelOverflowX: panel.scrollWidth - panel.clientWidth,
          bodyOverflowX: body.scrollWidth - body.clientWidth,
          closeRight: closeRect.right,
          closeTop: closeRect.top
        };
      });
      assert(metrics.panelOverflowX <= 4, `Overflow horizontal no painel (${theme}): ${JSON.stringify(metrics)}`);
      assert(metrics.bodyOverflowX <= 4, `Overflow horizontal no corpo (${theme}): ${JSON.stringify(metrics)}`);
      assert(metrics.closeRight <= metrics.vw + 2 && metrics.closeTop >= 0, `Botão #close fora da viewport (${theme})`);
    }
    await p.evaluate(() => document.documentElement.removeAttribute('data-ui-theme'));

    // 4. Ação direta ECO -> abre Mentor com query C50 e cor Brancas
    await p.click('#insightsPanel [data-train-query="C50"]');
    await p.waitForSelector('#mentorApp');
    assert.equal(await p.locator('#mentorQuery').inputValue(), 'C50');
    assert.equal(await p.locator('#mentorColorW').getAttribute('aria-pressed'), 'true');
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // 5. Estado vazio com ação #play
    await p.evaluate(async () => {
      const { openInsights } = await import('./insights.mjs');
      openInsights({ bots: [], historyList: [], rating: 800 });
    });
    await p.waitForSelector('#insightsEmptyState');
    await p.click('#insightsEmptyPlay');
    await p.waitForSelector('#botGallery');
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // 6. Partida antiga sem .insights -> "Seu próximo treino" dispara onReview(entry) após fechar modal
    await p.evaluate(async () => {
      const { openInsights } = await import('./insights.mjs');
      const { BASE_BOTS } = await import('./bots.mjs');
      window.__legacyReviewed = null;
      const legacy = {
        cause: '',
        pgn: '1. e4 e5 2. Nf3 Nc6',
        bot: 1,
        side: 'w',
        score: 0,
        assisted: false,
        date: Date.now() - 86400000,
        delta: -14
      };
      openInsights({
        bots: BASE_BOTS,
        historyList: [legacy],
        rating: 786,
        onReview: entry => { window.__legacyReviewed = entry; }
      });
    });
    await p.waitForSelector('#insightsPrimaryAction');
    await p.click('#insightsPrimaryAction');
    await p.waitForFunction(() => Boolean(window.__legacyReviewed));
    const legacyReviewed = await p.evaluate(() => window.__legacyReviewed?.pgn || '');
    assert.equal(legacyReviewed, '1. e4 e5 2. Nf3 Nc6');

    assert.deepEqual(errors, [], 'Erros de runtime encontrados: ' + errors.join('; '));
    console.log('ELECTRON INSIGHTS OK');
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

async function run() {
  await runUnitTests();
  if (!process.argv.includes('--unit-only')) {
    await runElectronTest();
  }
}

if (require.main === module) {
  run().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
