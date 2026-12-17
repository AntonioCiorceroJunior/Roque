const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function toUrl(relPath) {
  return pathToFileURL(path.join(__dirname, relPath)).href;
}

function makeAnalysis(fen, entries) {
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const candidates = entries
    .map((e, idx) => ({
      move: e.move,
      pv: e.pv || [e.move],
      depth: e.depth || 10,
      multipv: idx + 1,
      scoreType: e.mate != null ? 'mate' : 'cp',
      scoreValue: e.mate != null ? e.mate : e.cp,
      cp: e.mate != null ? Math.sign(e.mate) * (10000 - Math.abs(e.mate)) : e.cp,
      whiteCp: (turn === 'w' ? 1 : -1) * (e.mate != null ? Math.sign(e.mate) * (10000 - Math.abs(e.mate)) : e.cp),
      mate: e.mate ?? null,
      bound: null
    }))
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

async function run() {
  const { Chess } = await import(toUrl('node_modules/chess.js/dist/esm/chess.js'));
  const engine = await import(toUrl('engine.mjs'));
  const tactics = await import(toUrl('strength-tactics.mjs'));
  const strength = await import(toUrl('strength.mjs'));
  const { BASE_BOTS } = await import(toUrl('bots.mjs'));
  const { LEGENDS } = await import(toUrl('legends.mjs'));
  const { styleCandidates } = await import(toUrl('style-book.mjs'));
  const extraBots = JSON.parse(fs.readFileSync(path.join(__dirname, 'rivals.json'), 'utf8'));
  const playersBook = JSON.parse(fs.readFileSync(path.join(__dirname, 'players-book.json'), 'utf8'));

  // 1. Checagem estrutural e preservação de contratos
  {
    const appSrc = fs.readFileSync(path.join(__dirname, 'app.mjs'), 'utf8');
    assert.match(appSrc, /import\s*\{\s*LEGENDS\s*\}\s*from\s*['"]\.\/legends\.mjs['"]/, 'app.mjs deve importar LEGENDS');
    assert.match(appSrc, /\[\s*\.\.\.BASE_BOTS\s*,\s*\.\.\.extra\s*,\s*\.\.\.LEGENDS\s*\]/, 'app.mjs deve acrescentar ...LEGENDS por último preservando 0..52');
    assert(!/game\.moves\(\)\s*\[\s*0\s*\]/.test(appSrc), 'app.mjs não pode usar fallback game.moves()[0]');
    assert(!/Math\.random\(\)\s*<\s*bots\[bot\]\[4\]/.test(appSrc), 'app.mjs não pode sortear lances uniformes por randomChance');
    assert.match(appSrc, /Simulação de estilo/, 'UI em app.mjs deve indicar partida de simulação');
    assert.match(appSrc, /Livro histórico ativo/, 'UI em app.mjs deve indicar quando o livro histórico está ativo');
    assert.match(appSrc, /engineDegraded/, 'app.mjs deve rastrear falha do motor para não mudar rating');

    assert.equal(typeof engine.best, 'function', 'engine.mjs deve preservar export best');
    assert.equal(engine.best.length, 1, 'best(fen, level=20, depth=12, analysis=false) deve preservar assinatura padrão');
    assert.equal(typeof engine.analyzeCandidates, 'function', 'engine.mjs deve exportar analyzeCandidates');

    const allBots = [...BASE_BOTS, ...extraBots, ...LEGENDS];
    assert.equal(BASE_BOTS.length, 5);
    assert.equal(extraBots.length, 48);
    assert.equal(allBots[1][0], 'Luna');
    assert.equal(allBots[4][0], 'Atlas');
    assert.equal(allBots[18][0], 'Caio');
    assert.equal(allBots[25][0], 'Vini');
    assert.equal(allBots[30][0], 'Val');
    assert(LEGENDS.length >= 2, 'LEGENDS deve conter perfis de lendas e motores');
    for (const p of LEGENDS) {
      const info = strength.inspectProfile(p);
      assert(info.kind === 'legend' || info.kind === 'engine', `Tipo inválido em LEGENDS: ${info.name}`);
      assert(info.id.length > 0, `ID ausente em LEGENDS: ${info.name}`);
    }
  }

  // 2. engine.mjs: parseUciInfo por lado + MultiPV na mesma raiz em 1 único Worker + cancelamento
  {
    const whiteInfo = engine.parseUciInfo('info depth 10 multipv 1 score cp 45 pv e2e4 e7e5', 'w');
    assert.equal(whiteInfo.move, 'e2e4');
    assert.equal(whiteInfo.cp, 45);
    assert.equal(whiteInfo.whiteCp, 45);

    const blackInfo = engine.parseUciInfo('info depth 10 multipv 1 score cp 60 pv c7c5 g1f3', 'b');
    assert.equal(blackInfo.move, 'c7c5');
    assert.equal(blackInfo.cp, 60, 'score por lado deve ser positivo quando bom para as Pretas jogarem');
    assert.equal(blackInfo.whiteCp, -60, 'whiteCp deve refletir perspectiva das Brancas');

    const mateAgainst = engine.parseUciInfo('info depth 8 multipv 2 score mate -1 pv g8h8 d1d8', 'b');
    assert.equal(mateAgainst.mate, -1);
    assert(mateAgainst.cp <= -9000);

    let workerCount = 0;
    let lastWorker = null;
    const fen = new Chess().fen();
    const res = await engine.analyzeCandidates(fen, {
      multipv: 3,
      depth: 8,
      movetime: 400,
      extraMoves: ['b1c3'],
      extraDepth: 7,
      extraMovetime: 200,
      workerFactory() {
        workerCount++;
        lastWorker = createMockStockfishWorker((cmd) => {
          if (cmd === 'uci') return ['uciok'];
          if (cmd === 'isready') return ['readyok'];
          if (cmd === 'go depth 8') {
            return [
              'info depth 8 multipv 1 score cp 28 pv e2e4 e7e5',
              'info depth 8 multipv 1 score cp 99 upperbound pv e2e4 e7e5',
              'info depth 8 multipv 2 score cp 24 pv d2d4 d7d5',
              'info depth 8 multipv 3 score cp 16 pv g1f3 g8f6',
              'bestmove e2e4'
            ];
          }
          if (cmd.startsWith('go depth 7 searchmoves b1c3')) {
            return [
              'info depth 7 multipv 1 score cp 5 pv b1c3 d7d5',
              'bestmove b1c3'
            ];
          }
          return [];
        });
        return lastWorker;
      }
    });

    assert.equal(workerCount, 1, 'analyzeCandidates deve usar exatamente 1 único Worker por lance');
    assert.equal(lastWorker.terminated, true, 'Worker deve ser encerrado após concluir');
    assert.equal(res.bestMove, 'e2e4');
    assert.equal(res.bestCp, 28, 'upperbound não pode sobrescrever score exato da mesma profundidade');
    assert(res.byMove.has('b1c3'), 'extraMoves deve ser avaliado no mesmo Worker via searchmoves');
    assert.equal(res.byMove.get('b1c3').cp, 5);

    // Teste de cancelamento via AbortSignal
    const ac = new AbortController();
    let abortedWorker = null;
    const pAbort = engine.analyzeCandidates(fen, {
      signal: ac.signal,
      workerFactory() {
        abortedWorker = createMockStockfishWorker(() => []);
        return abortedWorker;
      }
    });
    ac.abort();
    await assert.rejects(pAbort, err => err && err.name === 'AbortError');
    assert.equal(abortedWorker.terminated, true, 'AbortSignal deve encerrar o Worker imediatamente');
  }

  // 3. Mate em 1 a favor (Mate do Pastor)
  {
    const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const game = new Chess(mateFen);
    const analysis = makeAnalysis(mateFen, [
      { move: 'h5f7', mate: 1 },
      { move: 'b1c3', cp: 15 },
      { move: 'd2d3', cp: 10 }
    ]);

    for (const profile of [BASE_BOTS[1], extraBots[9], extraBots[12], LEGENDS[6]]) {
      const decision = await strength.chooseMove(game, profile, {
        rating: 800,
        analyzeCandidates: async () => analysis,
        predict: async () => new Map([['b1c3', 0.55], ['d2d3', 0.30], ['h5f7', 0.15]]),
        rng: () => 0.5
      });
      assert.equal(decision.move, 'h5f7', `${profile[0]} deve jogar mate em 1 disponível`);
    }
  }

  // 4. Erro tático evitável: NÃO permitir mate em 1 (back-rank)
  {
    const backRankFen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1';
    const game = new Chess(backRankFen);
    const analysis = makeAnalysis(backRankFen, [
      { move: 'h7h6', cp: -480 },
      { move: 'g7g6', cp: -490 },
      { move: 'f7f6', cp: -500 },
      { move: 'g8f8', cp: -510 },
      { move: 'g8h8', mate: -1 }
    ]);

    const rBias = [0.01, 0.15, 0.33, 0.5, 0.72, 0.91, 0.99];
    for (const profile of [BASE_BOTS[0], BASE_BOTS[1], extraBots[10], extraBots[11]]) {
      for (const seed of rBias) {
        const decision = await strength.chooseMove(game, profile, {
          rating: 750,
          analyzeCandidates: async () => analysis,
          predict: async () => new Map([['g8h8', 0.85], ['h7h6', 0.10], ['g7g6', 0.05]]),
          rng: () => seed
        });
        assert.notEqual(decision.move, 'g8h8', `${profile[0]} não pode permitir mate em 1 evitável (seed=${seed})`);
      }
    }
  }

  // 5. Erro tático evitável: NÃO pendurar Dama sem compensação (mesmo com estilo xeques/capturas!)
  {
    const queenHangFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3';
    const game = new Chess(queenHangFen);
    const analysis = makeAnalysis(queenHangFen, [
      { move: 'f1c4', cp: 15 },
      { move: 'b1c3', cp: 10 },
      { move: 'd2d3', cp: -5 },
      { move: 'f3f7', cp: -780 }
    ]);

    const raviChecks = extraBots[11]; // 740, style 1 (Procura xeques)
    const doraCaptures = extraBots[12]; // 780, style 2 (Gosta de capturar)
    const luna = BASE_BOTS[1]; // 800
    const pingo = BASE_BOTS[0]; // 400

    for (const profile of [pingo, luna, raviChecks, doraCaptures]) {
      for (const seed of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        const decision = await strength.chooseMove(game, profile, {
          rating: 750,
          analyzeCandidates: async () => analysis,
          predict: async () => new Map([['f3f7', 0.75], ['f1c4', 0.15], ['b1c3', 0.10]]),
          rng: () => seed
        });
        assert.notEqual(decision.move, 'f3f7', `${profile[0]} não pode pendurar a dama em Qxf7+??`);
      }
    }
  }

  // 6. Erro tático evitável: NÃO pendurar Torre sem compensação
  {
    const rookHangFen = '8/ppp2kpp/8/3p4/8/8/PPP2PPP/4R1K1 w - - 0 1';
    const game = new Chess(rookHangFen);
    const analysis = makeAnalysis(rookHangFen, [
      { move: 'e1e5', cp: 460 },
      { move: 'e1e2', cp: 440 },
      { move: 'g1f1', cp: 420 },
      { move: 'e1e7', cp: -40 },
      { move: 'e1e6', cp: -60 }
    ]);

    for (const profile of [BASE_BOTS[1], extraBots[11], extraBots[13]]) {
      for (const seed of [0.05, 0.4, 0.85, 0.99]) {
        const decision = await strength.chooseMove(game, profile, {
          rating: 800,
          analyzeCandidates: async () => analysis,
          predict: async () => new Map([['e1e7', 0.50], ['e1e6', 0.35], ['e1e5', 0.10], ['e1e2', 0.05]]),
          rng: () => seed
        });
        assert.notEqual(decision.move, 'e1e7', `${profile[0]} não pode pendurar a torre em Re7+??`);
        assert.notEqual(decision.move, 'e1e6', `${profile[0]} não pode pendurar a torre em Re6??`);
      }
    }
  }

  // 7. Reequilíbrio graduado, limites de estilo/temperatura, diversidade e não tornar fracos invencíveis
  {
    const cPingo = strength.calibrationForProfile(strength.inspectProfile(BASE_BOTS[0]));
    const cLuna = strength.calibrationForProfile(strength.inspectProfile(BASE_BOTS[1]));
    const cBento = strength.calibrationForProfile(strength.inspectProfile(BASE_BOTS[2]));
    const cIara = strength.calibrationForProfile(strength.inspectProfile(BASE_BOTS[3]));
    const cAtlas = strength.calibrationForProfile(strength.inspectProfile(BASE_BOTS[4]));

    assert(cPingo.maxLossCp > cLuna.maxLossCp && cLuna.maxLossCp > cBento.maxLossCp);
    assert(cBento.maxLossCp > cIara.maxLossCp && cIara.maxLossCp > cAtlas.maxLossCp);
    assert(cPingo.maxStyleBonus <= 1.32 && cLuna.maxStyleBonus <= 1.32);
    assert(cPingo.effectiveTemp <= 1.15 && cAtlas.effectiveTemp >= 0.62);

    const startGame = new Chess();
    const startFen = startGame.fen();
    const startAnalysis = makeAnalysis(startFen, [
      { move: 'e2e4', cp: 28 },
      { move: 'd2d4', cp: 24 },
      { move: 'g1f3', cp: 18 },
      { move: 'c2c4', cp: 14 },
      { move: 'e2e3', cp: -22 },
      { move: 'b1c3', cp: -42 },
      { move: 'a2a3', cp: -85 },
      { move: 'f2f4', cp: -110 }
    ]);
    const startMaia = new Map([
      ['e2e4', 0.34],
      ['d2d4', 0.28],
      ['g1f3', 0.14],
      ['c2c4', 0.10],
      ['e2e3', 0.08],
      ['b1c3', 0.06]
    ]);

    const lunaMoves = new Set();
    const caioMoves = new Set();
    let lunaLossSum = 0;
    let atlasLossSum = 0;
    let lunaSuboptimal = 0;

    for (let i = 0; i < 25; i++) {
      const seed = (i + 0.5) / 25;
      const dLuna = await strength.chooseMove(startGame, BASE_BOTS[1], {
        rating: 800,
        analyzeCandidates: async () => startAnalysis,
        rng: () => seed
      });
      lunaMoves.add(dLuna.move);
      const lunaLoss = startAnalysis.bestCp - startAnalysis.byMove.get(dLuna.move).cp;
      lunaLossSum += lunaLoss;
      if (lunaLoss >= 20) lunaSuboptimal++;

      const dCaio = await strength.chooseMove(startGame, extraBots[13], {
        rating: 820,
        analyzeCandidates: async () => startAnalysis,
        predict: async () => startMaia,
        rng: () => seed
      });
      caioMoves.add(dCaio.move);

      const dAtlas = await strength.chooseMove(startGame, BASE_BOTS[4], {
        rating: 2100,
        analyzeCandidates: async () => startAnalysis,
        rng: () => seed
      });
      const atlasLoss = startAnalysis.bestCp - startAnalysis.byMove.get(dAtlas.move).cp;
      assert(atlasLoss <= cAtlas.maxLossCp, 'Atlas deve manter perda dentro do teto');
      atlasLossSum += atlasLoss;
    }

    const lunaMeanLoss = lunaLossSum / 25;
    const atlasMeanLoss = atlasLossSum / 25;
    assert(lunaMoves.size >= 3, `Luna deve ter diversidade de lances, obteve ${[...lunaMoves].join(',')}`);
    assert(caioMoves.size >= 3, `Caio (Maia-3) deve ter diversidade de lances, obteve ${[...caioMoves].join(',')}`);
    assert(lunaSuboptimal >= 6, 'Luna (800) não pode jogar como motor invencível em 100% dos lances');
    assert(lunaMeanLoss > atlasMeanLoss + 15, `Luna (800, média ${lunaMeanLoss.toFixed(1)} cp) deve errar mais que Atlas (2100, média ${atlasMeanLoss.toFixed(1)} cp)`);
  }

  // 8. Livro empírico real (players-book.json) com fen4 e pesos por ocorrências
  {
    const fischer = LEGENDS.find(p => p[7]?.id === 'fischer');
    assert(fischer, 'Perfil fischer deve existir em LEGENDS');
    const game = new Chess();

    let e4Hits = 0;
    let nonE4Hits = 0;
    for (let i = 0; i < 20; i++) {
      const seed = (i + 0.5) / 20;
      const decision = await strength.chooseMove(game, fischer, {
        rating: 1200,
        playersBook,
        styleCandidates,
        analyzeCandidates: async () => { throw new Error('Não deve chamar motor quando há lance no livro empírico'); },
        rng: () => seed
      });
      assert.equal(decision.source, 'players-book');
      assert.equal(decision.bookActive, true);
      assert.equal(decision.simulated, true);
      if (decision.move === 'e2e4') e4Hits++;
      else nonE4Hits++;
    }
    assert(e4Hits >= 15, `Fischer deve jogar 1.e4 na maioria das vezes pelo players-book (obteve ${e4Hits}/20)`);
    assert(nonE4Hits >= 1, 'Pesos empíricos devem permitir lances secundários reais do jogador');
  }

  // 9. style-book.mjs real (Napoleão id: 'napoleon') quando ausente do players-book.json
  {
    const napoleon = LEGENDS.find(p => p[7]?.id === 'napoleon');
    assert(napoleon, 'Perfil napoleon deve existir em LEGENDS');
    const game = new Chess();
    game.move('e4');
    game.move('e5');

    const cands = styleCandidates('napoleon', game);
    assert(cands.includes('d1f3'), 'styleCandidates deve sugerir 2.Qf3 (d1f3) para napoleon após 1.e4 e5');

    const fen = game.fen();
    const okDecision = await strength.chooseMove(game, napoleon, {
      rating: 900,
      playersBook: {}, // força ausência do livro empírico
      styleCandidates,
      analyzeCandidates: async () => makeAnalysis(fen, [
        { move: 'g1f3', cp: 28 },
        { move: 'f1c4', cp: 18 },
        { move: 'd1f3', cp: -42 }
      ]),
      rng: () => 0.1
    });
    assert.equal(okDecision.move, 'd1f3', 'Napoleão deve usar style-book quando perda é moderada');
    assert.equal(okDecision.source, 'style-book');
    assert.equal(okDecision.bookActive, true);
    assert.equal(okDecision.simulated, true);

    // Se um candidato de style-book causar perda grave, motor forte MultiPV deve rejeitá-lo
    const guardDecision = await strength.chooseMove(game, napoleon, {
      rating: 900,
      playersBook: {},
      styleCandidates: () => ['d1f3'],
      analyzeCandidates: async () => makeAnalysis(fen, [
        { move: 'g1f3', cp: 30 },
        { move: 'f1c4', cp: 20 },
        { move: 'd1f3', cp: -420 }
      ]),
      rng: () => 0.1
    });
    assert.notEqual(guardDecision.move, 'd1f3', 'Candidato de style-book com perda grande deve ser filtrado');
    assert.equal(guardDecision.source, 'legend-engine');
  }

  // 10. Motores dedicados: id 'stockfish' (skill 20, depth 14) e id 'maia' (predict nível válido sem adulteração)
  {
    const sfProfile = LEGENDS.find(p => p[7]?.id === 'stockfish');
    const maiaProfile = LEGENDS.find(p => p[7]?.id === 'maia');
    assert(sfProfile && maiaProfile, 'LEGENDS deve incluir motores stockfish e maia');

    const game = new Chess();
    let sfCall = null;
    const sfRes = await strength.chooseMove(game, sfProfile, {
      rating: 1200,
      best: async (fen, level, depth) => {
        sfCall = { fen, level, depth };
        return 'e2e4';
      }
    });
    assert.deepEqual(sfCall, { fen: game.fen(), level: 20, depth: 14 }, 'Motor stockfish deve chamar Stockfish skill 20 depth 14');
    assert.equal(sfRes.move, 'e2e4');
    assert.equal(sfRes.source, 'engine-stockfish');
    assert.equal(sfRes.simulated, false);

    let maiaCall = null;
    const maiaRes = await strength.chooseMove(game, maiaProfile, {
      rating: 150, // fora da faixa válida -> deve ser clamped
      predict: async (fen, priorFens, selfElo, oppoElo) => {
        maiaCall = { fen, priorFens, selfElo, oppoElo };
        return new Map([['d2d4', 0.88], ['e2e4', 0.12]]);
      },
      rng: () => 0.2
    });
    assert(maiaCall.selfElo >= 600 && maiaCall.selfElo <= 2600, `selfElo inválido para Maia-3: ${maiaCall.selfElo}`);
    assert(maiaCall.oppoElo >= 600 && maiaCall.oppoElo <= 2600, `oppoElo inválido para Maia-3: ${maiaCall.oppoElo}`);
    assert.equal(maiaRes.move, 'd2d4', 'Motor maia deve seguir predict sem adulteração de estilo');
    assert.equal(maiaRes.source, 'engine-maia');
    assert.equal(maiaRes.simulated, false);
  }

  // 11. Fallback seguro (sem game.moves()[0]) + sinalização de falha do motor (degraded: true)
  {
    // 11a. Fallback em posição com mate em 1
    const mateGame = new Chess('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
    const fbMate = await strength.chooseMove(mateGame, BASE_BOTS[1], {
      rating: 800,
      analyzeCandidates: async () => { throw new Error('Worker falhou'); },
      best: async () => { throw new Error('Worker falhou'); },
      rng: () => 0.3
    });
    assert.equal(fbMate.move, 'h5f7', 'Fallback heurístico deve encontrar mate em 1 em vez de game.moves()[0]');
    assert.equal(fbMate.degraded, true, 'Falha de motor deve marcar degraded=true para preservar rating');
    assert.equal(fbMate.fallback, true);

    // 11a2. Fallback na posição inicial não escolhe lance de borda a2a3 (típico moves()[0])
    const initGame = new Chess();
    const fbInit = tactics.safeHeuristicMove(initGame);
    assert.notEqual(fbInit, 'a2a3', 'Fallback heurístico não deve escolher a2a3 como game.moves()[0]');

    // 11b. Fallback em posição de mate de corredor não permite mate em 1
    const safeGame = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1');
    const fbSafe = await strength.chooseMove(safeGame, extraBots[12], {
      rating: 800,
      predict: async () => { throw new Error('ONNX offline'); },
      analyzeCandidates: async () => { throw new Error('Worker falhou'); },
      best: async () => { throw new Error('Worker falhou'); },
      rng: () => 0.5
    });
    assert.notEqual(fbSafe.move, 'g8h8', 'Fallback heurístico não pode permitir mate em 1');
    assert.equal(fbSafe.degraded, true);

    // 11c. Fallback não pendura a dama
    const qGame = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3');
    const fbQueen = tactics.safeHeuristicMove(qGame, { style: 1 });
    assert.notEqual(fbQueen, 'f3f7', 'Fallback heurístico não pode pendurar a dama');
  }

  console.log('STRENGTH TESTS OK');
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
