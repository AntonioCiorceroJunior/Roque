const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Chess } = require('chess.js');

const CRITICAL_LABELS = new Set(['Imprecisão', 'Erro', 'Erro grave', 'Chance perdida']);

function makeMove(fen, moveSpec) {
  const game = new Chess(fen);
  const m = game.move(moveSpec);
  assert(m, `Lance ilegal ${moveSpec} na posição ${fen}`);
  return m;
}

function checkResultShape(res, validLabels, context = '') {
  assert(res && typeof res === 'object', `Resultado inválido (${context})`);
  assert(validLabels.has(res.label), `Label inesperada "${res.label}" (${context})`);
  assert(typeof res.reason === 'string' && res.reason.trim().length > 0, `Motivo vazio (${context})`);
  assert(typeof res.loss === 'number' && Number.isFinite(res.loss) && res.loss >= 0, `loss inválido ${res.loss} (${context})`);
  assert(
    typeof res.expectedLoss === 'number' && Number.isFinite(res.expectedLoss) && res.expectedLoss >= 0 && res.expectedLoss <= 1,
    `expectedLoss inválido ${res.expectedLoss} (${context})`
  );
  assert.equal(typeof res.critical, 'boolean', `critical deve ser boolean (${context})`);
  assert.equal(typeof res.forced, 'boolean', `forced deve ser boolean (${context})`);
  assert.equal(res.critical, CRITICAL_LABELS.has(res.label), `critical incoerente para ${res.label} (${context})`);
}

async function run() {
  const { evaluate, classify, expectedPoints, logisticSlope } = await import(
    pathToFileURL(path.join(__dirname, 'analysis.mjs')).href
  );
  const { summary } = await import(
    pathToFileURL(path.join(__dirname, 'metrics.mjs')).href
  );
  const { grades } = await import(
    pathToFileURL(path.join(__dirname, 'report.mjs')).href
  );

  const validLabels = new Set(Object.keys(grades));

  // 1. Modelo logístico e monotonicidade com nível (rating)
  assert(Math.abs(logisticSlope(400) - 0.0037) < 1e-9);
  assert(Math.abs(logisticSlope(800) - 0.0038) < 1e-9);
  assert(Math.abs(logisticSlope(2400) - 0.0042) < 1e-9);
  assert(logisticSlope(600) < logisticSlope(1200) && logisticSlope(1200) < logisticSlope(2000));
  assert.equal(logisticSlope(undefined), logisticSlope(800));
  assert.equal(logisticSlope(null), logisticSlope(800));
  assert.equal(expectedPoints(0, 800), 0.5);
  assert.equal(expectedPoints(9999, 800), 1);
  assert.equal(expectedPoints(-9999, 800), 0);
  assert(Math.abs(expectedPoints(200, 1000) + expectedPoints(-200, 1000) - 1) < 1e-12);

  // Posição neutra fora da teoria de aberturas
  const MID_WHITE = 'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8';
  const MID_BLACK = 'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 b - - 0 8';
  const wQuiet = makeMove(MID_WHITE, 'a2a3');
  const wBest = makeMove(MID_WHITE, 'h2h3');
  const wTurnaround = makeMove(MID_WHITE, 'f1e1');
  const bQuiet = makeMove(MID_BLACK, 'a7a6');
  const bBest = makeMove(MID_BLACK, 'h7h6');

  // 2. Categorias oficiais (0.02 / 0.05 / 0.10 / 0.20) para brancas e pretas + efeito do rating
  const whiteBands = [
    [-15, 'Excelente', false],
    [-35, 'Bom', false],
    [-75, 'Imprecisão', true],
    [-150, 'Erro', true],
    [-300, 'Erro grave', true]
  ];
  for (const [afterCp, expectedLabel, isCrit] of whiteBands) {
    const res = classify(wQuiet, { move: 'h2h3', cp: 0, second: -10 }, { move: 'a7a6', cp: afterCp }, null, 800);
    checkResultShape(res, validLabels, `white band ${afterCp}`);
    assert.equal(res.label, expectedLabel);
    assert.equal(res.critical, isCrit);
    assert.equal(res.loss, Math.abs(afterCp));
    assert.equal(res.forced, false);
  }

  const blackBands = [
    [15, 'Excelente', false],
    [35, 'Bom', false],
    [75, 'Imprecisão', true],
    [150, 'Erro', true],
    [300, 'Erro grave', true]
  ];
  for (const [afterCp, expectedLabel, isCrit] of blackBands) {
    const res = classify(bQuiet, { move: 'h7h6', cp: 0, second: 10 }, { move: 'a2a3', cp: afterCp }, null, 800);
    checkResultShape(res, validLabels, `black band ${afterCp}`);
    assert.equal(res.label, expectedLabel);
    assert.equal(res.critical, isCrit);
    assert.equal(res.loss, Math.abs(afterCp));
    assert.equal(res.forced, false);
  }

  // Sensibilidade ao nível do jogador em posição equilibrada
  const lowRatingRes = classify(wQuiet, { move: 'h2h3', cp: 0 }, { move: 'a7a6', cp: -52 }, null, 500);
  const highRatingRes = classify(wQuiet, { move: 'h2h3', cp: 0 }, { move: 'a7a6', cp: -52 }, null, 2300);
  checkResultShape(lowRatingRes, validLabels, 'rating 500');
  checkResultShape(highRatingRes, validLabels, 'rating 2300');
  assert(highRatingRes.expectedLoss > lowRatingRes.expectedLoss, 'Perda esperada deve crescer com o nível em posição equilibrada');
  assert.equal(lowRatingRes.label, 'Bom');
  assert.equal(highRatingRes.label, 'Imprecisão');

  // 3. Perda em posição ganha vs equilibrada (mesma perda bruta de 150cp)
  const wBalanced150 = classify(wQuiet, { move: 'h2h3', cp: 0 }, { move: 'a7a6', cp: -150 }, null, 800);
  const wWinning150 = classify(wQuiet, { move: 'h2h3', cp: 750 }, { move: 'a7a6', cp: 600 }, null, 800);
  const wCrushing200 = classify(wQuiet, { move: 'h2h3', cp: 1200 }, { move: 'a7a6', cp: 1000 }, null, 800);
  checkResultShape(wBalanced150, validLabels, 'white balanced 150');
  checkResultShape(wWinning150, validLabels, 'white winning 150');
  checkResultShape(wCrushing200, validLabels, 'white crushing 200');
  assert.equal(wBalanced150.label, 'Erro');
  assert.equal(wWinning150.label, 'Bom');
  assert.equal(wWinning150.loss, 150);
  assert.equal(wWinning150.critical, false);
  assert(wWinning150.expectedLoss < 0.05);
  assert.equal(wCrushing200.label, 'Excelente');
  assert.equal(wCrushing200.loss, 200);
  assert.equal(wCrushing200.critical, false);

  const bBalanced150 = classify(bQuiet, { move: 'h7h6', cp: 0 }, { move: 'a2a3', cp: 150 }, null, 800);
  const bWinning150 = classify(bQuiet, { move: 'h7h6', cp: -750 }, { move: 'a2a3', cp: -600 }, null, 800);
  checkResultShape(bBalanced150, validLabels, 'black balanced 150');
  checkResultShape(bWinning150, validLabels, 'black winning 150');
  assert.equal(bBalanced150.label, 'Erro');
  assert.equal(bWinning150.label, 'Bom');
  assert.equal(bWinning150.loss, 150);
  assert.equal(bWinning150.critical, false);

  // 4. Oscilação de profundidade no melhor lance e variações de distância de mate
  const depthOscWhite = classify(wBest, { move: 'h2h3', cp: 100, second: 40 }, { move: 'a7a6', cp: -20 }, null, 800);
  checkResultShape(depthOscWhite, validLabels, 'depth oscillation white');
  assert.equal(depthOscWhite.label, 'Melhor lance');
  assert.equal(depthOscWhite.loss, 0);
  assert.equal(depthOscWhite.expectedLoss, 0);

  const depthOscBlack = classify(bBest, { move: 'h7h6', cp: -100, second: -40 }, { move: 'a2a3', cp: 20 }, null, 800);
  checkResultShape(depthOscBlack, validLabels, 'depth oscillation black');
  assert.equal(depthOscBlack.label, 'Melhor lance');
  assert.equal(depthOscBlack.loss, 0);
  assert.equal(depthOscBlack.expectedLoss, 0);

  const mateDistWhite = classify(wQuiet, { move: 'h2h3', cp: 9998 }, { move: 'a7a6', cp: 9995 }, null, 800);
  checkResultShape(mateDistWhite, validLabels, 'mate distance white');
  assert.equal(mateDistWhite.label, 'Excelente');
  assert.equal(mateDistWhite.expectedLoss, 0);
  assert.equal(mateDistWhite.critical, false);

  const mateDistBlack = classify(bQuiet, { move: 'h7h6', cp: -9998 }, { move: 'a2a3', cp: -9995 }, null, 800);
  checkResultShape(mateDistBlack, validLabels, 'mate distance black');
  assert.equal(mateDistBlack.label, 'Excelente');
  assert.equal(mateDistBlack.expectedLoss, 0);
  assert.equal(mateDistBlack.critical, false);

  const matedAlready = classify(wQuiet, { move: 'h2h3', cp: -9994 }, { move: 'a7a6', cp: -9997 }, null, 800);
  checkResultShape(matedAlready, validLabels, 'already mated distance');
  assert.equal(matedAlready.label, 'Bom');
  assert.equal(matedAlready.expectedLoss, 0);
  assert.equal(matedAlready.critical, false);

  const missedMateWhite = classify(wQuiet, { move: 'h2h3', cp: 9998 }, { move: 'a7a6', cp: 120 }, null, 800);
  checkResultShape(missedMateWhite, validLabels, 'missed mate white');
  assert.equal(missedMateWhite.label, 'Chance perdida');
  assert.equal(missedMateWhite.critical, true);

  const missedMateBlack = classify(bQuiet, { move: 'h7h6', cp: -9998 }, { move: 'a2a3', cp: -120 }, null, 800);
  checkResultShape(missedMateBlack, validLabels, 'missed mate black');
  assert.equal(missedMateBlack.label, 'Chance perdida');
  assert.equal(missedMateBlack.critical, true);

  const missedGift = classify(wQuiet, { move: 'h2h3', cp: 320 }, { move: 'a7a6', cp: 20 }, { cp: 0 }, 800);
  checkResultShape(missedGift, validLabels, 'missed opponent blunder');
  assert.equal(missedGift.label, 'Chance perdida');
  assert.equal(missedGift.critical, true);

  // 5. Lance forçado (única jogada legal) para brancas e pretas
  const FORCED_WHITE_FEN = '6k1/8/8/8/8/8/7P/r6K w - - 0 1';
  assert.equal(new Chess(FORCED_WHITE_FEN).moves().length, 1);
  const forcedW = makeMove(FORCED_WHITE_FEN, 'h1g2');
  const forcedWRes = classify(forcedW, { move: 'h1g2', cp: -400 }, { move: 'a1a2', cp: -650 }, null, 800);
  checkResultShape(forcedWRes, validLabels, 'forced white');
  assert.equal(forcedWRes.label, 'Melhor lance');
  assert.equal(forcedWRes.reason, 'Única jogada legal');
  assert.equal(forcedWRes.forced, true);
  assert.equal(forcedWRes.loss, 0);
  assert.equal(forcedWRes.expectedLoss, 0);
  assert.equal(forcedWRes.critical, false);

  // Mesmo se second existir, lance forçado não recebe ! automático
  const forcedWNoGreat = classify(forcedW, { move: 'h1g2', cp: 0, second: -400 }, { move: 'a1a2', cp: 0 }, null, 800);
  checkResultShape(forcedWNoGreat, validLabels, 'forced white no great');
  assert.equal(forcedWNoGreat.label, 'Melhor lance');
  assert.equal(forcedWNoGreat.forced, true);

  const FORCED_BLACK_FEN = 'R6k/7p/8/8/8/8/8/6K1 b - - 0 1';
  assert.equal(new Chess(FORCED_BLACK_FEN).moves().length, 1);
  const forcedB = makeMove(FORCED_BLACK_FEN, 'h8g7');
  const forcedBRes = classify(forcedB, { move: 'h8g7', cp: 500 }, { move: 'a8a7', cp: 700 }, null, 800);
  checkResultShape(forcedBRes, validLabels, 'forced black');
  assert.equal(forcedBRes.label, 'Melhor lance');
  assert.equal(forcedBRes.reason, 'Única jogada legal');
  assert.equal(forcedBRes.forced, true);
  assert.equal(forcedBRes.loss, 0);
  assert.equal(forcedBRes.expectedLoss, 0);

  // 6. Grande lance (!): única defesa, virada decisiva e bloqueio de recaptura trivial
  const onlyDefW = classify(wBest, { move: 'h2h3', cp: -20, second: -260 }, { move: 'g4h5', cp: -20 }, null, 800);
  checkResultShape(onlyDefW, validLabels, 'only defense white');
  assert.equal(onlyDefW.label, 'Grande lance');
  assert.equal(onlyDefW.loss, 0);
  assert.equal(onlyDefW.forced, false);

  const onlyDefB = classify(bBest, { move: 'h7h6', cp: 20, second: 260 }, { move: 'g5h4', cp: 20 }, null, 800);
  checkResultShape(onlyDefB, validLabels, 'only defense black');
  assert.equal(onlyDefB.label, 'Grande lance');
  assert.equal(onlyDefB.loss, 0);

  const turnaroundRes = classify(wTurnaround, { move: 'f1e1', cp: 320, second: 130 }, { move: 'a7a6', cp: 320 }, { cp: -40 }, 800);
  checkResultShape(turnaroundRes, validLabels, 'decisive turnaround');
  assert.equal(turnaroundRes.label, 'Grande lance');

  // Recaptura trivial após troca não deve ganhar !
  const RECAPTURE_FEN = 'r1bqkbnr/pppp1pp1/2B4p/4p3/4P3/5N1P/PPPP1PP1/RNBQK2R b KQkq - 0 5';
  const trivialRecap = makeMove(RECAPTURE_FEN, 'd7c6');
  const trivialRecapRes = classify(trivialRecap, { move: 'd7c6', cp: 0, second: 320 }, { move: 'd2d3', cp: 0 }, null, 800);
  checkResultShape(trivialRecapRes, validLabels, 'trivial recapture');
  assert.equal(trivialRecapRes.label, 'Melhor lance');

  // Posição já ganha com duas opções boas não vira Grande lance
  const alreadyWinningBest = classify(wBest, { move: 'h2h3', cp: 800, second: 550 }, { move: 'a7a6', cp: 800 }, null, 800);
  checkResultShape(alreadyWinningBest, validLabels, 'already winning best');
  assert.equal(alreadyWinningBest.label, 'Melhor lance');

  // 7. Genial (!!): sacrifício voluntário (inclusive bispo por peão) vs troca comum e desperado
  const GREEK_GIFT_WHITE = 'r1bq1rk1/pppnbppp/4p3/3p4/3P4/3B1N2/PPP2PPP/R1BQ1RK1 w - - 0 9';
  const bxh7 = makeMove(GREEK_GIFT_WHITE, 'd3h7');

  const sacBest = classify(bxh7, { move: 'd3h7', cp: 320, second: 40 }, { move: 'g8h7', cp: 320 }, null, 800);
  checkResultShape(sacBest, validLabels, 'greek gift best');
  assert.equal(sacBest.label, 'Genial');
  assert.equal(sacBest.loss, 0);
  assert.equal(sacBest.critical, false);

  const sacNearBest = classify(bxh7, { move: 'f1e1', cp: 160, second: 150 }, { move: 'g8h7', cp: 150 }, null, 800);
  checkResultShape(sacNearBest, validLabels, 'greek gift near best');
  assert.equal(sacNearBest.label, 'Genial');
  assert.equal(sacNearBest.critical, false);

  // Sem vitória trivial prévia: se segunda opção já ganha fácil, não vira Genial
  const sacAlreadyWon = classify(bxh7, { move: 'd3h7', cp: 800, second: 650 }, { move: 'g8h7', cp: 800 }, null, 800);
  checkResultShape(sacAlreadyWon, validLabels, 'sac already won');
  assert.notEqual(sacAlreadyWon.label, 'Genial');

  // Sacrifício voluntário de bispo por peão para as pretas (...Bxh2+)
  const GREEK_GIFT_BLACK = 'r1bq1rk1/ppp2ppp/3b1n2/3p4/3P4/4P3/PPPNBPPP/R1BQ1RK1 b - - 0 9';
  const bxh2 = makeMove(GREEK_GIFT_BLACK, 'd6h2');
  const sacBlack = classify(bxh2, { move: 'd6h2', cp: -320, second: -40 }, { move: 'g1h2', cp: -320 }, null, 800);
  checkResultShape(sacBlack, validLabels, 'greek gift black');
  assert.equal(sacBlack.label, 'Genial');
  assert.equal(sacBlack.loss, 0);

  // Troca comum com recaptura imediata de material equivalente NÃO é Genial
  const COMMON_TRADE_FEN = 'r1bq1rk1/ppp2ppp/5n2/3p4/8/1BN2N2/PPP2PPP/R1BQ1RK1 w - - 0 9';
  const bxd5 = makeMove(COMMON_TRADE_FEN, 'b3d5');
  const tradeRes = classify(bxd5, { move: 'b3d5', cp: 120, second: 40 }, { move: 'f6d5', cp: 120 }, null, 800);
  checkResultShape(tradeRes, validLabels, 'common trade');
  assert.equal(tradeRes.label, 'Melhor lance');

  // Peça presa (desperado involuntário) NÃO é Genial
  const TRAPPED_KNIGHT_FEN = '4rk2/5pp1/4p2N/7p/8/8/5PPP/6K1 w - - 0 1';
  const desperado = makeMove(TRAPPED_KNIGHT_FEN, 'h6f7');
  const desperadoRes = classify(desperado, { move: 'h6f7', cp: -10, second: -150 }, { move: 'f8f7', cp: -10 }, null, 800);
  checkResultShape(desperadoRes, validLabels, 'involuntary desperado');
  assert.notEqual(desperadoRes.label, 'Genial');

  // 8. Teoria de abertura e capivarada 1. f3 e5 2. g4 Qh4#
  const startMove = makeMove(new Chess().fen(), 'e2e4');
  const bookRes = classify(startMove, { move: 'e2e4', cp: 25, second: 20 }, { move: 'e7e5', cp: 25 }, null, 800);
  checkResultShape(bookRes, validLabels, 'opening book 1.e4');
  assert.equal(bookRes.label, 'Lance de livro');
  assert.equal(bookRes.loss, 0);
  assert.equal(bookRes.expectedLoss, 0);

  const foolsGame = new Chess();
  foolsGame.loadPgn('1. f3 e5 2. g4 Qh4#');
  const foolsMoves = foolsGame.history({ verbose: true });
  assert.equal(foolsMoves.length, 4);

  // 1. f3 está em openings.json (Barnes Opening), mas teoria não deve encobrir imprecisão
  const f3Res = classify(foolsMoves[0], { move: 'e2e4', cp: 25, second: 20 }, { move: 'e7e5', cp: -65 }, null, 800);
  checkResultShape(f3Res, validLabels, '1. f3');
  assert.equal(f3Res.label, 'Imprecisão');
  assert.equal(f3Res.critical, true);

  // 1... e5
  const e5Res = classify(foolsMoves[1], { move: 'e7e5', cp: -65, second: -50 }, { move: 'e2e4', cp: -65 }, { cp: 25 }, 800);
  checkResultShape(e5Res, validLabels, '1... e5');
  assert.equal(e5Res.critical, false);
  assert.equal(e5Res.loss, 0);

  // 2. g4 -> Capivarada (Erro grave)
  const g4Res = classify(foolsMoves[2], { move: 'e2e4', cp: -65, second: -70 }, { move: 'd8h4', cp: -9999 }, { cp: -65 }, 800);
  checkResultShape(g4Res, validLabels, '2. g4');
  assert.equal(g4Res.label, 'Erro grave');
  assert.equal(g4Res.critical, true);

  // 2... Qh4# -> Mate em 1 banal (mesmo presente no openings.json, não vira livro nem !)
  const qh4Res = classify(foolsMoves[3], { move: 'd8h4', cp: -9999, second: -120 }, { move: '', cp: -10000 }, { cp: -65 }, 800);
  checkResultShape(qh4Res, validLabels, '2... Qh4#');
  assert.equal(qh4Res.label, 'Melhor lance');
  assert.equal(qh4Res.loss, 0);
  assert.equal(qh4Res.expectedLoss, 0);
  assert.equal(qh4Res.critical, false);
  assert.equal(qh4Res.forced, false);

  // 9. evaluate(fen) em posições terminais
  const whiteMated = await evaluate(foolsGame.fen());
  assert.deepEqual(whiteMated, { cp: -10000, move: '' });

  const scholarGame = new Chess();
  scholarGame.loadPgn('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#');
  const blackMated = await evaluate(scholarGame.fen());
  assert.deepEqual(blackMated, { cp: 10000, move: '' });

  const stalemateEval = await evaluate('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.deepEqual(stalemateEval, { cp: 0, move: '' });

  // 10. metrics.mjs summary: uso de expectedLoss + preservação do fallback cp
  const dummyMoves = Array.from({ length: 18 }, (_, i) => ({
    color: i % 2 === 0 ? 'w' : 'b',
    san: i === 0 ? 'Nf3' : i === 16 ? 'Qxf7+' : 'e4',
    captured: i === 16 ? 'p' : undefined
  }));
  const expResults = [];
  expResults[1] = { label: 'Bom', loss: 200, expectedLoss: 0.03 }; // ply 0 (Abertura)
  expResults[3] = { label: 'Excelente', loss: 5, expectedLoss: 0 }; // ply 2 (Abertura, zero explícito)
  expResults[17] = { label: 'Melhor lance', loss: 0, expectedLoss: 0 }; // ply 16 (Meio-jogo)

  const expSummary = summary(dummyMoves, [], expResults, 'w');
  const expectedBomAcc = Math.round(100 * Math.exp(-3.5 * 0.03)); // 90 (não 51 do fallback cp!)
  assert.equal(expectedBomAcc, 90);
  assert.equal(expSummary.phases[0], Math.round((90 + 100) / 2)); // 95
  assert.equal(expSummary.phases[1], 100);
  assert.equal(expSummary.phases[2], null);
  assert.equal(expSummary.accuracy, Math.round((90 + 100 + 100) / 3)); // 97
  assert.equal(expSummary.count, 3);
  assert.equal(expSummary.checks, 1);
  assert.equal(expSummary.captures, 1);
  assert.equal(expSummary.counts['Bom'], 1);
  assert.equal(expSummary.counts['Excelente'], 1);
  assert.equal(expSummary.counts['Melhor lance'], 1);

  // Fallback cp quando expectedLoss está ausente (compatibilidade legada)
  const legacyResults = [];
  legacyResults[1] = { label: 'Erro grave', loss: 300 }; // exp(-1) = 37
  legacyResults[17] = { label: 'Melhor lance', loss: 0 }; // 100
  const legacySummary = summary(dummyMoves, [], legacyResults, 'w');
  assert.equal(legacySummary.phases[0], Math.round(100 * Math.exp(-1))); // 37
  assert.equal(legacySummary.phases[1], 100);
  assert.equal(legacySummary.phases[2], null);
  assert.equal(legacySummary.accuracy, Math.round((37 + 100) / 2)); // 69
  assert.equal(legacySummary.count, 2);

  console.log('GRADING TESTS OK');
}

if (require.main === module) {
  run().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
