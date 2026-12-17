const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Chess } = require('chess.js');

const REQUIRED_IDS = [
  'fischer',
  'carlsen',
  'nakamura',
  'ding',
  'firouzja',
  'mvl',
  'kasparov',
  'karpov',
  'tal',
  'kramnik',
  'nepo',
  'anand',
  'gukesh',
  'prag',
  'arjun',
  'oro',
  'supi',
  'krikor',
  'capablanca',
  'polgar',
  'morphy',
  'napoleon',
  'abdusattorov',
  'keymer',
  'caruana',
  'bacrot'
];

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

function legalUciSet(game) {
  return new Set(
    game.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''))
  );
}

function assertValidCandidates(candidates, game, context) {
  assert(Array.isArray(candidates), `${context}: retorno deve ser array`);
  const legal = legalUciSet(game);
  const seen = new Set();
  for (const uci of candidates) {
    assert.equal(typeof uci, 'string', `${context}: candidato deve ser string`);
    assert.match(uci, UCI_RE, `${context}: UCI inválido (${uci})`);
    assert(legal.has(uci), `${context}: lance UCI ilegal na posição (${uci})`);
    assert(!seen.has(uci), `${context}: candidato duplicado (${uci})`);
    seen.add(uci);
  }
}

async function run() {
  const modUrl = pathToFileURL(path.join(__dirname, 'style-book.mjs')).href;
  const { styleCandidates, STYLE_REPERTOIRES, STYLE_IDS } = await import(modUrl);

  assert.equal(typeof styleCandidates, 'function', 'styleCandidates deve ser função exportada');
  assert(Array.isArray(STYLE_IDS), 'STYLE_IDS deve ser array');
  assert.equal(REQUIRED_IDS.length, 26, 'Devem existir 26 IDs obrigatórios');

  let totalLines = 0;
  let totalPlies = 0;

  for (const id of REQUIRED_IDS) {
    assert(
      Object.prototype.hasOwnProperty.call(STYLE_REPERTOIRES, id),
      `Repertório ausente para o id obrigatório: ${id}`
    );
    assert(STYLE_IDS.includes(id), `STYLE_IDS deve incluir ${id}`);

    const rep = STYLE_REPERTOIRES[id];
    assert(Array.isArray(rep.white) && rep.white.length >= 1, `${id}: precisa de ao menos 1 linha de brancas`);
    assert(Array.isArray(rep.black) && rep.black.length >= 2, `${id}: precisa de linhas de pretas contra e4 e d4`);

    // Verifica resposta inicial de brancas
    const startGame = new Chess();
    const whiteStart = styleCandidates(id, startGame);
    assertValidCandidates(whiteStart, startGame, `${id} (início brancas)`);
    assert(whiteStart.length >= 1, `${id}: deve retornar ao menos 1 candidato de brancas na posição inicial`);

    // Verifica resposta de pretas contra 1.e4
    const afterE4 = new Chess();
    afterE4.move('e4');
    const blackVsE4 = styleCandidates(id, afterE4);
    assertValidCandidates(blackVsE4, afterE4, `${id} (pretas vs 1.e4)`);
    assert(blackVsE4.length >= 1, `${id}: deve retornar ao menos 1 resposta de pretas contra 1.e4`);

    // Verifica resposta de pretas contra 1.d4
    const afterD4 = new Chess();
    afterD4.move('d4');
    const blackVsD4 = styleCandidates(id, afterD4);
    assertValidCandidates(blackVsD4, afterD4, `${id} (pretas vs 1.d4)`);
    assert(blackVsD4.length >= 1, `${id}: deve retornar ao menos 1 resposta de pretas contra 1.d4`);

    // Percorre realmente todas as linhas de brancas e pretas lance a lance
    const sideGroups = [
      { side: 'w', lines: rep.white },
      { side: 'b', lines: rep.black }
    ];

    for (const { side, lines } of sideGroups) {
      for (const [lineIdx, line] of lines.entries()) {
        totalLines++;
        const tokens = line.trim().split(/\s+/);
        assert(
          tokens.length >= 6 && tokens.length <= 14,
          `${id} [${side}#${lineIdx}]: esperado entre 6 e 14 meios-lances, encontrado ${tokens.length}`
        );

        const g = new Chess();
        for (const [ply, san] of tokens.entries()) {
          totalPlies++;
          const turn = g.turn();
          const candidates = styleCandidates(id, g);
          assertValidCandidates(candidates, g, `${id} [${side}#${lineIdx} ply ${ply}]`);

          const played = g.move(san);
          assert(played, `${id} [${side}#${lineIdx} ply ${ply}]: lance ilegal ${san}`);
          const playedUci = played.from + played.to + (played.promotion || '');

          if (turn === side) {
            assert(
              candidates.includes(playedUci),
              `${id} [${side}#${lineIdx} ply ${ply}]: esperado ${playedUci} (${san}) em [${candidates.join(', ')}]`
            );
          }
        }
      }
    }
  }

  // Requisito específico do Napoleão: interpretação livre 1.e4 e5 2.Qf3 e clássicos de pretas
  {
    const g = new Chess();
    assert(styleCandidates('napoleon', g).includes('e2e4'), 'Napoleão deve abrir com 1.e4');
    g.move('e4');
    assert(styleCandidates('napoleon', g).includes('e7e5'), 'Napoleão de pretas vs 1.e4 deve incluir 1...e5');
    g.move('e5');
    assert(styleCandidates('napoleon', g).includes('d1f3'), 'Napoleão após 1.e4 e5 deve incluir 2.Qf3 (d1f3)');

    const gD4 = new Chess();
    gD4.move('d4');
    assert(styleCandidates('napoleon', gD4).includes('d7d5'), 'Napoleão de pretas vs 1.d4 deve incluir 1...d5');
  }

  // Isolamento entre repertório de brancas e de pretas (não contaminar lados)
  {
    const start = new Chess();
    const fischerWhite = styleCandidates('fischer', start);
    assert(fischerWhite.includes('e2e4'), 'Fischer de brancas deve abrir com e2e4');
    assert(!fischerWhite.includes('d2d4'), 'Linha de pretas do Fischer vs 1.d4 não deve contaminar brancas');

    const afterE4 = new Chess();
    afterE4.move('e4');
    const fischerBlack = styleCandidates('fischer', afterE4);
    assert(fischerBlack.includes('c7c5'), 'Fischer de pretas vs 1.e4 deve jogar Siciliana (c7c5)');
    assert(!fischerBlack.includes('e7e5'), 'Linha de brancas do Fischer (1.e4 e5) não deve contaminar pretas');
  }

  // Transposição e posição carregada diretamente por FEN (sem histórico)
  {
    const gDirect = new Chess();
    for (const san of ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'd5']) gDirect.move(san);
    const fromFen = new Chess(gDirect.fen());
    const candsA = styleCandidates('kramnik', gDirect);
    const candsB = styleCandidates('kramnik', fromFen);
    assert.deepEqual(candsB, candsA, 'Consulta via FEN sem histórico deve bater com partida jogada');
    assertValidCandidates(candsB, fromFen, 'kramnik (transposição via FEN)');
    assert(candsB.includes('c4d5'), 'Kramnik deve reconhecer transposição para 4.cxd5');
  }

  // Casos defensivos, normalização de id, fora do livro e imutabilidade do retorno
  {
    const start = new Chess();
    assert.deepEqual(styleCandidates('desconhecido', start), []);
    assert.deepEqual(styleCandidates('', start), []);
    assert.deepEqual(styleCandidates(null, start), []);
    assert.deepEqual(styleCandidates(undefined, start), []);
    assert.deepEqual(styleCandidates('__proto__', start), []);
    assert.deepEqual(styleCandidates('constructor', start), []);
    assert.deepEqual(styleCandidates('fischer', null), []);
    assert.deepEqual(styleCandidates('fischer', {}), []);

    // Normalização de maiúsculas/espaços
    assert.deepEqual(styleCandidates('  FISCHER ', start), styleCandidates('fischer', start));

    // Posição fora do livro e xeque-mate
    const mate = new Chess();
    for (const san of ['f3', 'e5', 'g4', 'Qh4#']) mate.move(san);
    assert.deepEqual(styleCandidates('carlsen', mate), []);

    // Imutabilidade do cache interno
    const first = styleCandidates('morphy', start);
    const snapshot = [...first];
    first.push('a1a1');
    assert.deepEqual(styleCandidates('morphy', start), snapshot);
  }

  console.log(
    `OK: style-book verificado (${REQUIRED_IDS.length} jogadores, ${totalLines} linhas, ${totalPlies} meios-lances legais).`
  );
}

run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
