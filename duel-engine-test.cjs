const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function toUrl(relPath) {
  return pathToFileURL(path.join(__dirname, relPath)).href;
}

function getFen4(game) {
  return game.fen().split(' ').slice(0, 4).join(' ');
}

function legalMovesMap(game) {
  return new Map(
    game.moves({ verbose: true }).map(m => [m.from + m.to + (m.promotion || ''), m])
  );
}

function expectedFrequentFromBook(game, id, book) {
  const entry = book && book[id];
  if (!entry || !entry.positions) return null;
  const fen4 = getFen4(game);
  const pos = entry.positions[fen4];
  if (!pos) return null;

  const legal = legalMovesMap(game);
  const items = [];
  let total = 0;
  for (const [rawUci, rawCount] of Object.entries(pos)) {
    const uci = String(rawUci || '').trim().toLowerCase();
    const count = Number(rawCount);
    if (!legal.has(uci) || !Number.isFinite(count) || count <= 0) continue;
    items.push({ uci, count });
    total += count;
  }
  if (!items.length) return null;
  items.sort((a, b) => b.count - a.count || (a.uci < b.uci ? -1 : a.uci > b.uci ? 1 : 0));
  return {
    move: items[0].uci,
    count: items[0].count,
    total,
    games: Number(entry.games) || 0
  };
}

function makeAnalysis(fen, entries) {
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const candidates = entries
    .map((e, idx) => {
      const cp = e.mate != null ? Math.sign(e.mate) * (10000 - Math.abs(e.mate)) : e.cp;
      return {
        move: e.move,
        pv: e.pv || [e.move],
        depth: e.depth || 10,
        multipv: idx + 1,
        scoreType: e.mate != null ? 'mate' : 'cp',
        scoreValue: e.mate != null ? e.mate : e.cp,
        cp,
        whiteCp: (turn === 'w' ? 1 : -1) * cp,
        mate: e.mate ?? null,
        bound: null
      };
    })
    .sort((a, b) => b.cp - a.cp);

  return {
    fen,
    turn,
    bestMove: candidates[0]?.move || '',
    bestCp: candidates[0]?.cp ?? 0,
    bestMate: candidates[0]?.mate ?? null,
    depth: 10,
    candidates,
    byMove: new Map(candidates.map(c => [c.move, c]))
  };
}

function createMockStockfishWorker(script) {
  let terminated = false;
  const sent = [];
  const worker = {
    onmessage: null,
    onerror: null,
    postMessage(cmd) {
      if (terminated) return;
      sent.push(cmd);
      queueMicrotask(() => {
        if (terminated || !worker.onmessage) return;
        const responses = script(cmd, sent);
        if (!Array.isArray(responses)) return;
        for (const line of responses) {
          if (terminated || !worker.onmessage) break;
          worker.onmessage({ data: line });
        }
      });
    },
    terminate() {
      terminated = true;
    },
    get terminated() {
      return terminated;
    },
    sent
  };
  return worker;
}

const VALID_SOURCES = new Set(['history', 'style', 'engine', 'forced', 'fallback']);

async function run() {
  const { Chess } = await import(toUrl('node_modules/chess.js/dist/esm/chess.js'));
  const engine = await import(toUrl('engine.mjs'));
  const strength = await import(toUrl('strength.mjs'));
  const { LEGENDS } = await import(toUrl('legends.mjs'));
  const duel = await import(toUrl('duel-engine.mjs'));
  const playersBook = JSON.parse(fs.readFileSync(path.join(__dirname, 'players-book.json'), 'utf8'));

  // 0. Checagem estrutural: sem import de rivals.mjs nem maia
  {
    const src = fs.readFileSync(path.join(__dirname, 'duel-engine.mjs'), 'utf8');
    assert(!/rivals\.mjs/.test(src), 'duel-engine.mjs não deve importar rivals.mjs');
    assert(!/ai\/human/.test(src), 'duel-engine.mjs não deve importar maia (ai/human)');
    assert.equal(typeof duel.chooseDuelMove, 'function', 'deve exportar chooseDuelMove');
    assert.equal(typeof duel.createDuelChooser, 'function', 'deve exportar createDuelChooser');
  }

  const carlsen = LEGENDS.find(p => p[7]?.id === 'carlsen');
  const supi = LEGENDS.find(p => p[7]?.id === 'supi');
  const napoleon = LEGENDS.find(p => p[7]?.id === 'napoleon');
  assert(carlsen, 'Perfil Carlsen deve existir em LEGENDS');
  assert(supi, 'Perfil Supi deve existir em LEGENDS');
  assert(napoleon, 'Perfil Napoleão deve existir em LEGENDS');

  // 1. Duelo Carlsen x Supi e cores opostas (players-book.json real + fixture determinística)
  {
    const makeSimpleAnalysis = async (fen) => {
      const board = new Chess(fen);
      const moves = board.moves({ verbose: true }).slice(0, 4);
      return makeAnalysis(
        fen,
        moves.map((m, i) => ({ move: m.from + m.to + (m.promotion || ''), cp: 24 - i * 6 }))
      );
    };
    const chooseRealBook = duel.createDuelChooser({ analyzeCandidates: makeSimpleAnalysis });

    // 1a. Carlsen (Brancas) x Supi (Pretas) usando chooseDuelMove real na abertura
    const startGame = new Chess();
    const expCarlsenWhite = expectedFrequentFromBook(startGame, 'carlsen', playersBook);
    assert(expCarlsenWhite, 'Carlsen deve ter lances históricos na posição inicial em players-book.json');

    const cWhite = await duel.chooseDuelMove(startGame, carlsen, { mode: 'frequent' });
    assert.equal(cWhite.source, 'history');
    assert.equal(cWhite.move, expCarlsenWhite.move);
    assert.equal(cWhite.count, expCarlsenWhite.count);
    assert.equal(cWhite.total, expCarlsenWhite.total);
    assert.equal(cWhite.games, expCarlsenWhite.games);
    assert.equal(startGame.fen(), new Chess().fen(), 'chooseDuelMove não pode mutar game');

    // Simula 6 meios-lances nos dois sentidos: Carlsen (w) x Supi (b) e Supi (w) x Carlsen (b)
    for (const [whiteP, blackP, label] of [
      [carlsen, supi, 'Carlsen(w) x Supi(b)'],
      [supi, carlsen, 'Supi(w) x Carlsen(b)']
    ]) {
      const g = new Chess();
      for (let ply = 0; ply < 6; ply++) {
        const active = g.turn() === 'w' ? whiteP : blackP;
        const activeId = active[7].id;
        const fenBefore = g.fen();
        const pgnBefore = g.pgn();
        const exp = expectedFrequentFromBook(g, activeId, playersBook);

        const res = exp
          ? await duel.chooseDuelMove(g, active, { mode: 'frequent' })
          : await chooseRealBook(g, active, { mode: 'frequent' });

        assert(res && typeof res.move === 'string', `${label} ply ${ply}: deve retornar lance`);
        assert(VALID_SOURCES.has(res.source), `${label} ply ${ply}: source inválido (${res.source})`);
        assert.equal(g.fen(), fenBefore, `${label} ply ${ply}: game não pode ser mutado`);
        assert.equal(g.pgn(), pgnBefore, `${label} ply ${ply}: PGN não pode ser mutado`);

        const legal = legalMovesMap(g);
        assert(legal.has(res.move), `${label} ply ${ply}: lance ${res.move} deve ser legal para ${g.turn()}`);
        assert.equal(legal.get(res.move).color, g.turn(), `${label} ply ${ply}: deve respeitar cor`);

        if (exp) {
          assert.equal(res.source, 'history', `${label} ply ${ply}: deve usar history`);
          assert.equal(res.move, exp.move);
          assert.equal(res.count, exp.count);
          assert.equal(res.total, exp.total);
          assert.equal(res.games, exp.games);
        }

        const played = g.move({
          from: res.move.slice(0, 2),
          to: res.move.slice(2, 4),
          promotion: res.move[4]
        });
        assert(played, `${label} ply ${ply}: lance retornado deve ser aplicável`);
      }
    }

    // 1b. Isolamento estrito de id e cor em fixture Carlsen x Supi
    const gInit = new Chess();
    const fenStart = getFen4(gInit);
    const gAfterD4 = new Chess();
    gAfterD4.move('d4');
    const fenAfterD4 = getFen4(gAfterD4);
    const gAfterE4 = new Chess();
    gAfterE4.move('e4');
    const fenAfterE4 = getFen4(gAfterE4);

    const fixtureBook = {
      carlsen: {
        games: 1200,
        positions: {
          [fenStart]: { d2d4: 410, e2e4: 390, c2c4: 150 },
          [fenAfterE4]: { c7c5: 220, e7e5: 180 }
        }
      },
      supi: {
        games: 450,
        positions: {
          [fenStart]: { e2e4: 260, d2d4: 110 },
          [fenAfterD4]: { g8f6: 140, d7d5: 60 }
        }
      }
    };
    const chooseFixture = duel.createDuelChooser({ playersBook: fixtureBook });

    const cw = await chooseFixture(gInit, carlsen, { mode: 'frequent' });
    assert.deepEqual(cw, { move: 'd2d4', source: 'history', count: 410, total: 950, games: 1200 });

    const sb = await chooseFixture(gAfterD4, supi, { mode: 'frequent' });
    assert.deepEqual(sb, { move: 'g8f6', source: 'history', count: 140, total: 200, games: 450 });

    const sw = await chooseFixture(gInit, supi, { mode: 'frequent' });
    assert.deepEqual(sw, { move: 'e2e4', source: 'history', count: 260, total: 370, games: 450 });

    const cb = await chooseFixture(gAfterE4, carlsen, { mode: 'frequent' });
    assert.deepEqual(cb, { move: 'c7c5', source: 'history', count: 220, total: 400, games: 1200 });
  }

  // 2. Frequência (empate determinístico + ignorar ilegais sem adulterar total) e probabilidades em 'varied'
  {
    const gStart = new Chess();
    const fenStart = getFen4(gStart);

    // Empate determinístico independente da ordem das chaves + lance ilegal ignorado
    const tieBook1 = {
      carlsen: {
        games: 900,
        positions: {
          [fenStart]: { e2e4: 50, d2d4: 50, c2c4: 20, a1a8: 999, e7e5: 300 }
        }
      }
    };
    const tieBook2 = {
      carlsen: {
        games: 900,
        positions: {
          [fenStart]: { c2c4: 20, d2d4: 50, e2e4: 50 }
        }
      }
    };

    const r1 = await duel.createDuelChooser({ playersBook: tieBook1 })(gStart, carlsen, { mode: 'frequent' });
    const r2 = await duel.createDuelChooser({ playersBook: tieBook2 })(gStart, carlsen, { mode: 'frequent' });
    assert.deepEqual(r1, { move: 'd2d4', source: 'history', count: 50, total: 120, games: 900 });
    assert.deepEqual(r2, r1, 'Empate em frequent deve ser determinístico independente da ordem das chaves');

    // Probabilidades proporcionais em 'varied'
    const probBook = {
      supi: {
        games: 500,
        positions: {
          [fenStart]: { e2e4: 70, d2d4: 20, c2c4: 10 }
        }
      }
    };
    const chooseProb = duel.createDuelChooser({ playersBook: probBook });
    const hits = { e2e4: 0, d2d4: 0, c2c4: 0 };
    const expectedCount = { e2e4: 70, d2d4: 20, c2c4: 10 };

    for (let i = 0; i < 1000; i++) {
      const seed = (i + 0.5) / 1000;
      const res = await chooseProb(gStart, supi, { mode: 'varied', rng: () => seed });
      assert.equal(res.source, 'history');
      assert.equal(res.total, 100);
      assert.equal(res.games, 500);
      assert.equal(res.count, expectedCount[res.move]);
      hits[res.move]++;
    }
    assert.equal(hits.e2e4, 700, 'e2e4 deve ocorrer com probabilidade 70%');
    assert.equal(hits.d2d4, 200, 'd2d4 deve ocorrer com probabilidade 20%');
    assert.equal(hits.c2c4, 100, 'c2c4 deve ocorrer com probabilidade 10%');
  }

  // 3. Pretas em modo 'best' com mock (perspectiva correta + preferir repertório forte + optar por motor se todas ruins)
  {
    const gBlack = new Chess();
    gBlack.move('e4');
    const fen = gBlack.fen();
    const fen4 = getFen4(gBlack);

    const blackBook = {
      supi: {
        games: 400,
        positions: {
          [fen4]: { e7e5: 90, c7c5: 30 }
        }
      }
    };

    // 3a. Pretas: c7c5 (+25 para Pretas, whiteCp -25) é forte e deve vencer e7e5 (-85, whiteCp +85) apesar de menor contagem
    let capturedOpts = null;
    const chooseStrongRep = duel.createDuelChooser({
      playersBook: blackBook,
      analyzeCandidates: async (reqFen, opts) => {
        capturedOpts = { reqFen, opts };
        return makeAnalysis(reqFen, [
          { move: 'g8f6', cp: 35 },
          { move: 'c7c5', cp: 25 },
          { move: 'e7e5', cp: -85 }
        ]);
      }
    });

    const bestStrong = await chooseStrongRep(gBlack, supi, { mode: 'best' });
    assert.equal(capturedOpts.reqFen, fen);
    assert.deepEqual(capturedOpts.opts.extraMoves, ['e7e5', 'c7c5']);
    assert.deepEqual(bestStrong, {
      move: 'c7c5',
      source: 'history',
      count: 30,
      total: 120,
      games: 400
    });

    // 3b. Perspectiva das Pretas também correta quando mock fornece apenas whiteCp
    const chooseWhiteCpOnly = duel.createDuelChooser({
      playersBook: blackBook,
      analyzeCandidates: async () => ({
        candidates: [
          { move: 'g8f6', whiteCp: -35, depth: 10 },
          { move: 'c7c5', whiteCp: -25, depth: 10 },
          { move: 'e7e5', whiteCp: 85, depth: 10 }
        ]
      })
    });
    const bestWhiteCp = await chooseWhiteCpOnly(gBlack, supi, { mode: 'best' });
    assert.deepEqual(bestWhiteCp, {
      move: 'c7c5',
      source: 'history',
      count: 30,
      total: 120,
      games: 400
    });

    // 3c. Todas candidatas do repertório das Pretas são ruins -> optar por melhor do motor com source 'engine'
    const chooseAllBad = duel.createDuelChooser({
      playersBook: blackBook,
      analyzeCandidates: async (reqFen) => makeAnalysis(reqFen, [
        { move: 'e7e6', cp: 40 },
        { move: 'c7c5', cp: -90 },
        { move: 'e7e5', cp: -140 }
      ])
    });
    const bestEngineFallback = await chooseAllBad(gBlack, supi, { mode: 'best' });
    assert.deepEqual(bestEngineFallback, {
      move: 'e7e6',
      source: 'engine',
      count: 0,
      total: 120,
      games: 400
    });

    // 3d. Integração real com analyzeCandidates de engine.mjs via mock Worker para Pretas
    let workerCalls = 0;
    const chooseRealEngine = duel.createDuelChooser({
      playersBook: blackBook,
      analyzeCandidates: (reqFen, opts) => engine.analyzeCandidates(reqFen, {
        ...opts,
        workerFactory() {
          workerCalls++;
          return createMockStockfishWorker((cmd) => {
            if (cmd === 'uci') return ['uciok'];
            if (cmd === 'isready') return ['readyok'];
            if (cmd.startsWith('go depth ') && !cmd.includes('searchmoves')) {
              return [
                'info depth 10 multipv 1 score cp 40 pv g8f6 e4e5',
                'info depth 10 multipv 2 score cp 28 pv c7c5 g1f3',
                'bestmove g8f6'
              ];
            }
            if (cmd.includes('searchmoves')) {
              return [
                'info depth 8 multipv 1 score cp -75 pv e7e5 g1f3',
                'bestmove e7e5'
              ];
            }
            return [];
          });
        }
      })
    });
    const bestWithRealParser = await chooseRealEngine(gBlack, supi, { mode: 'best' });
    assert.equal(workerCalls, 1, 'Deve usar exatamente 1 Worker via engine.analyzeCandidates');
    assert.deepEqual(bestWithRealParser, {
      move: 'c7c5',
      source: 'history',
      count: 30,
      total: 120,
      games: 400
    });
  }

  // 4. Garantias táticas: mate em 1 e evitar mate imediato evitável
  {
    const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const mateGame = new Chess(mateFen);
    const mateFen4 = getFen4(mateGame);

    // 4a. Mate em 1 fora do histórico deve ser jogado em todos os modos
    const nonMateBook = {
      carlsen: { games: 300, positions: { [mateFen4]: { b1c3: 50 } } }
    };
    const chooseMateOutside = duel.createDuelChooser({
      playersBook: nonMateBook,
      analyzeCandidates: async () => { throw new Error('Não precisa chamar motor quando há mate em 1'); }
    });
    for (const mode of ['frequent', 'varied', 'best']) {
      const res = await chooseMateOutside(mateGame, carlsen, { mode });
      assert.deepEqual(res, { move: 'h5f7', source: 'forced', count: 0, total: 50, games: 300 });
    }

    // 4b. Mate em 1 dentro do histórico preserva source 'history' e contagem exata
    const withMateBook = {
      carlsen: { games: 300, positions: { [mateFen4]: { b1c3: 50, h5f7: 2 } } }
    };
    const chooseMateInside = duel.createDuelChooser({ playersBook: withMateBook });
    const mateHist = await chooseMateInside(mateGame, carlsen, { mode: 'frequent' });
    assert.deepEqual(mateHist, { move: 'h5f7', source: 'history', count: 2, total: 52, games: 300 });

    // 4c. Evitar deixar mate imediato evitável sem adulterar total
    const backRankFen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1';
    const backRankGame = new Chess(backRankFen);
    const backRankFen4 = getFen4(backRankGame);

    const mixedSafetyBook = {
      supi: { games: 250, positions: { [backRankFen4]: { g8h8: 80, h7h6: 10 } } }
    };
    const chooseSafeHist = duel.createDuelChooser({ playersBook: mixedSafetyBook });
    const safeFreq = await chooseSafeHist(backRankGame, supi, { mode: 'frequent' });
    assert.deepEqual(safeFreq, { move: 'h7h6', source: 'history', count: 10, total: 90, games: 250 });

    const safeVaried = await chooseSafeHist(backRankGame, supi, { mode: 'varied', rng: () => 0.01 });
    assert.deepEqual(safeVaried, { move: 'h7h6', source: 'history', count: 10, total: 90, games: 250 });

    // 4d. Se TODOS os lances históricos permitem mate em 1 evitável, recusa histórico e escolhe defesa segura
    const onlyBlunderBook = {
      supi: { games: 250, positions: { [backRankFen4]: { g8h8: 80 } } }
    };
    const chooseRejectBlunderBook = duel.createDuelChooser({
      playersBook: onlyBlunderBook,
      analyzeCandidates: async (reqFen) => makeAnalysis(reqFen, [
        { move: 'h7h6', cp: -480 },
        { move: 'g7g6', cp: -490 },
        { move: 'g8h8', mate: -1 }
      ])
    });
    const safeEsc = await chooseRejectBlunderBook(backRankGame, supi, { mode: 'frequent', rng: () => 0.2 });
    assert.notEqual(safeEsc.move, 'g8h8', 'Não pode escolher lance histórico que permite mate em 1 evitável');
    assert.equal(safeEsc.source, 'engine');
    assert.equal(safeEsc.count, 0);
    assert.equal(safeEsc.total, 80);
    assert.equal(safeEsc.games, 250);
  }

  // 5. Sem histórico: estilo individual, styleCandidates, chooseMove com book vazio e 'best' privilegiando força
  {
    const gNap = new Chess();
    gNap.move('e4');
    gNap.move('e5');
    const fen = gNap.fen();

    const spyCalls = [];
    const chooseOutOfBook = duel.createDuelChooser({
      playersBook: {},
      chooseMove: async (game, profile, ctx) => {
        spyCalls.push({ profile, ctx });
        return strength.chooseMove(game, profile, ctx);
      },
      analyzeCandidates: async () => makeAnalysis(fen, [
        { move: 'g1f3', cp: 28 },
        { move: 'f1c4', cp: 18 },
        { move: 'd1f3', cp: -42 }
      ])
    });

    const napFreq = await chooseOutOfBook(gNap, napoleon, { mode: 'frequent', rng: () => 0.1 });
    assert.deepEqual(napFreq, { move: 'd1f3', source: 'style', count: 0, total: 0, games: 0 });
    assert.deepEqual(spyCalls[0].ctx.playersBook, {}, 'Sem histórico deve passar book vazio para chooseMove');
    assert.equal(spyCalls[0].ctx.predict, null, 'Não deve passar predict da Maia');

    const napBest = await chooseOutOfBook(gNap, napoleon, { mode: 'best', rng: () => 0.9 });
    assert.deepEqual(napBest, { move: 'g1f3', source: 'engine', count: 0, total: 0, games: 0 });
    assert.equal(napoleon[1], 960, 'Perfil original não pode ser mutado em best');
  }

  // 6. Cancelamento via AbortController (antes e depois de await)
  {
    const gStart = new Chess();
    const fenStart = getFen4(gStart);

    // 6a. Sinal já abortado antes da chamada
    let bookCalled = false;
    let engineCalled = false;
    const choosePreAbort = duel.createDuelChooser({
      getPlayersBook: async () => { bookCalled = true; return {}; },
      analyzeCandidates: async () => { engineCalled = true; return makeAnalysis(gStart.fen(), [{ move: 'e2e4', cp: 20 }]); }
    });
    const ac1 = new AbortController();
    ac1.abort();
    await assert.rejects(
      choosePreAbort(gStart, carlsen, { mode: 'best', signal: ac1.signal }),
      err => err && err.name === 'AbortError'
    );
    assert.equal(bookCalled, false, 'Não deve carregar livro se já abortado');
    assert.equal(engineCalled, false, 'Não deve chamar motor se já abortado');

    // 6b. Abortado durante await de getPlayersBook
    const ac2 = new AbortController();
    const chooseAbortBook = duel.createDuelChooser({
      getPlayersBook: async () => {
        ac2.abort();
        return { carlsen: { games: 100, positions: { [fenStart]: { e2e4: 50 } } } };
      }
    });
    await assert.rejects(
      chooseAbortBook(gStart, carlsen, { mode: 'frequent', signal: ac2.signal }),
      err => err && err.name === 'AbortError'
    );

    // 6c. Abortado durante await de analyzeCandidates em 'best' com histórico
    const ac3 = new AbortController();
    const chooseAbortBest = duel.createDuelChooser({
      playersBook: { carlsen: { games: 100, positions: { [fenStart]: { e2e4: 50, d2d4: 40 } } } },
      analyzeCandidates: async () => {
        ac3.abort();
        return makeAnalysis(gStart.fen(), [{ move: 'e2e4', cp: 25 }]);
      }
    });
    await assert.rejects(
      chooseAbortBest(gStart, carlsen, { mode: 'best', signal: ac3.signal }),
      err => err && err.name === 'AbortError'
    );

    // 6d. Abortado durante await de analyzeCandidates fora do histórico (não pode degradar para fallback)
    const ac4 = new AbortController();
    const chooseAbortOut = duel.createDuelChooser({
      playersBook: {},
      analyzeCandidates: async (_fen, opts) => new Promise((_resolve, reject) => {
        const onAbort = () => reject(Object.assign(new Error('Busca cancelada'), { name: 'AbortError' }));
        opts.signal.addEventListener('abort', onAbort, { once: true });
      })
    });
    const pAbortOut = chooseAbortOut(gStart, carlsen, { mode: 'best', signal: ac4.signal });
    ac4.abort();
    await assert.rejects(pAbortOut, err => err && err.name === 'AbortError');
  }

  // 7. Fallback seguro, lance forçado, game over e imutabilidade
  {
    // 7a. Fallback sem histórico quando motor falha (não pendura dama nem permite mate em 1)
    const queenHangGame = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3');
    const chooseFailingEngine = duel.createDuelChooser({
      playersBook: {},
      analyzeCandidates: async () => { throw new Error('Worker indisponível'); },
      best: async () => { throw new Error('Worker indisponível'); }
    });
    const fbQueen = await chooseFailingEngine(queenHangGame, carlsen, { mode: 'best', rng: () => 0.3 });
    assert.equal(fbQueen.source, 'fallback');
    assert.notEqual(fbQueen.move, 'f3f7', 'Fallback não pode pendurar a dama');
    assert(legalMovesMap(queenHangGame).has(fbQueen.move));
    assert.equal(fbQueen.count, 0);
    assert.equal(fbQueen.total, 0);
    assert.equal(fbQueen.games, 0);

    const backRankGame = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1');
    const fbBackRank = await chooseFailingEngine(backRankGame, supi, { mode: 'frequent', rng: () => 0.5 });
    assert.equal(fbBackRank.source, 'fallback');
    assert.notEqual(fbBackRank.move, 'g8h8', 'Fallback não pode permitir mate em 1 evitável');

    // 7b. Fallback em modo 'best' com histórico quando analyzeCandidates falha
    const gStart = new Chess();
    const fenStart = getFen4(gStart);
    const chooseBestFail = duel.createDuelChooser({
      playersBook: { carlsen: { games: 800, positions: { [fenStart]: { d2d4: 60, e2e4: 40 } } } },
      analyzeCandidates: async () => { throw new Error('Worker falhou'); }
    });
    const fbBest = await chooseBestFail(gStart, carlsen, { mode: 'best' });
    assert.deepEqual(fbBest, { move: 'd2d4', source: 'fallback', count: 60, total: 100, games: 800 });

    // 7c. Lance único legal -> source 'forced' sem chamar motor
    const forcedGame = new Chess('7k/8/5K2/8/8/8/8/6R1 b - - 0 1');
    const chooseForced = duel.createDuelChooser({
      playersBook: {},
      analyzeCandidates: async () => { throw new Error('Não deve chamar motor em lance único'); }
    });
    const forcedRes = await chooseForced(forcedGame, supi, { mode: 'best' });
    assert.deepEqual(forcedRes, { move: 'h8h7', source: 'forced', count: 0, total: 0, games: 0 });

    // 7d. Game over (xeque-mate, afogamento, material insuficiente) -> null
    const checkmateGame = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    const stalemateGame = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    const insuffGame = new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1');

    assert.equal(await chooseForced(checkmateGame, carlsen, { mode: 'frequent' }), null);
    assert.equal(await chooseForced(stalemateGame, supi, { mode: 'best' }), null);
    assert.equal(await chooseForced(insuffGame, carlsen, { mode: 'varied' }), null);
  }

  console.log('DUEL ENGINE TESTS OK');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
