const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function runUnitChecks() {
  const rosterMod = await import(pathToFileURL(path.join(__dirname, 'duel-roster.mjs')).href);
  const legendsMod = await import(pathToFileURL(path.join(__dirname, 'legends.mjs')).href);

  const {
    DUEL_PROFILES,
    ORIGINAL_PORTRAIT_IDS,
    buildDuelProfiles,
    computeRosterDepth,
    filterRosterProfiles,
    extractRosterEvents,
    hasBuiltInPortrait,
    normalizeSearchText
  } = rosterMod;

  const originalLegends = legendsMod.LEGENDS.filter(p => p?.[7]?.kind === 'legend');
  assert.strictEqual(originalLegends.length, 26, 'Esperava 26 mestres clássicos em legends.mjs');
  assert.strictEqual(ORIGINAL_PORTRAIT_IDS.size, 26);

  assert.ok(Array.isArray(DUEL_PROFILES), 'DUEL_PROFILES deve ser um array');
  assert.ok(DUEL_PROFILES.length >= 26, 'DUEL_PROFILES deve conter ao menos os 26 mestres originais');

  // Nenhum motor (stockfish/maia) e nenhum ID duplicado
  const seenIds = new Set();
  for (const profile of DUEL_PROFILES) {
    assert.ok(Array.isArray(profile) && profile.length >= 8, 'Perfil deve ter formato compatível de array');
    const details = profile[7];
    assert.strictEqual(details.kind, 'legend');
    assert.ok(details.id && typeof details.id === 'string');
    const normId = details.id.toLowerCase();
    assert.ok(!seenIds.has(normId), `ID duplicado em DUEL_PROFILES: ${normId}`);
    seenIds.add(normId);
    assert.notStrictEqual(normId, 'stockfish');
    assert.notStrictEqual(normId, 'maia');
    if (details.rosterOnly) {
      assert.strictEqual(profile[2], 20, `Skill deve ser 20 para ${normId}`);
      assert.ok(profile[3] >= 12 && profile[3] <= 17, `Depth fora da faixa 12..17 para ${normId}: ${profile[3]}`);
      assert.strictEqual(profile[4], 0);
      assert.strictEqual(profile[5], 0, `Não deve inventar estilo para ${normId}`);
      assert.strictEqual(profile[6], 1);
      assert.strictEqual(hasBuiltInPortrait(profile), false, `Novo perfil não deve usar retrato inexistente: ${normId}`);
    }
  }

  // Preserva Carlsen e Supi originais
  for (const orig of originalLegends) {
    const id = orig[7].id.toLowerCase();
    const merged = DUEL_PROFILES.find(p => p[7].id.toLowerCase() === id);
    assert.ok(merged, `Mestre original ausente em DUEL_PROFILES: ${id}`);
    assert.strictEqual(merged[0], orig[0]);
    assert.strictEqual(merged[1], orig[1]);
    assert.strictEqual(merged[5], orig[5]);
    assert.strictEqual(Boolean(merged[7].rosterOnly), false);
    assert.strictEqual(hasBuiltInPortrait(merged), true);
  }

  // Validação pura de merge, deduplicação, depth, busca sem acentos e filtro por evento
  assert.strictEqual(computeRosterDepth(2100), 12);
  assert.strictEqual(computeRosterDepth(2450), 12);
  assert.strictEqual(computeRosterDepth(2650), 14);
  assert.strictEqual(computeRosterDepth(2750), 15);
  assert.strictEqual(computeRosterDepth(2850), 16);
  assert.strictEqual(computeRosterDepth(3100), 17);

  const synthetic = buildDuelProfiles(legendsMod.LEGENDS, [
    {
      id: 'carlsen',
      name: 'Nome Ignorado',
      country: 'XX',
      rating: 1234,
      period: '2025',
      events: ['Norway Chess 2025'],
      games: 88,
      source: 'https://example.invalid/carlsen'
    },
    {
      id: 'fide99001',
      name: 'Álex Peña',
      country: 'ES',
      rating: 2680,
      period: '03/2025',
      events: ['Circuito Ibérico 2025'],
      games: 42,
      source: 'https://example.invalid/99001'
    },
    {
      id: 'fide99001',
      name: 'Duplicado',
      country: 'ES',
      rating: 2500,
      period: '2024',
      events: ['Circuito Ibérico 2025', 'Aberto de Madri 2024'],
      games: 60,
      source: 'https://example.invalid/99001-dup'
    }
  ]);

  assert.strictEqual(synthetic.length, 27);
  const mergedCarlsen = synthetic.find(p => p[7].id === 'carlsen');
  assert.strictEqual(mergedCarlsen[0], 'Magnus Carlsen');
  assert.strictEqual(mergedCarlsen[7].country, 'NO');
  assert.ok(mergedCarlsen[7].events.includes('Norway Chess 2025'));
  assert.strictEqual(mergedCarlsen[7].games, 88);
  assert.strictEqual(Boolean(mergedCarlsen[7].rosterOnly), false);

  const synthNew = synthetic.find(p => p[7].id === 'fide99001');
  assert.ok(synthNew);
  assert.strictEqual(synthNew[0], 'Álex Peña');
  assert.strictEqual(synthNew[1], 2680);
  assert.strictEqual(synthNew[2], 20);
  assert.strictEqual(synthNew[3], 14);
  assert.strictEqual(synthNew[5], 0);
  assert.strictEqual(synthNew[7].rosterOnly, true);
  assert.strictEqual(synthNew[7].monogram, 'ÁP');
  assert.deepStrictEqual(synthNew[7].events, ['Circuito Ibérico 2025', 'Aberto de Madri 2024']);
  assert.strictEqual(synthNew[7].games, 60);
  assert.strictEqual(hasBuiltInPortrait(synthNew), false);

  assert.strictEqual(filterRosterProfiles(synthetic, { query: 'alex pena' })[0]?.[7]?.id, 'fide99001');
  assert.strictEqual(filterRosterProfiles(synthetic, { query: 'espanha' })[0]?.[7]?.id, 'fide99001');
  assert.strictEqual(filterRosterProfiles(synthetic, { query: 'etienne' })[0]?.[7]?.id, 'bacrot');
  assert.strictEqual(filterRosterProfiles(synthetic, { event: 'Circuito Ibérico 2025' }).length, 1);
  assert.ok(extractRosterEvents(synthetic).some(ev => ev.name === 'Norway Chess 2025'));

  return { duelProfiles: DUEL_PROFILES, normalizeSearchText };
}

async function runElectronChecks(duelProfiles, normalizeSearchText) {
  const newPlayers = duelProfiles.filter(p => p?.[7]?.rosterOnly);
  assert.ok(newPlayers.length >= 2, 'Esperava ao menos 2 novos jogadores em duel-roster.json para o teste E2E');

  const withEvents = newPlayers.filter(p => Array.isArray(p[7].events) && p[7].events.length > 0);
  const newWhite = withEvents[0] || newPlayers[0];
  const newBlack = newPlayers.find(p => p[7].id !== newWhite[7].id) || newPlayers[1];
  const newWhiteId = newWhite[7].id;
  const newBlackId = newBlack[7].id;

  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-roster-'));
  const app = await _electron.launch({
    executablePath: process.env.ROQUE_BIN,
    args: ['--user-data-dir=' + profileDir, ...(process.env.ROQUE_BIN ? [] : ['.'])]
  });

  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on('pageerror', err => errors.push(err.message));
    p.on('dialog', d => d.accept());
    p.setDefaultTimeout(16000);

    await p.context().setOffline(true);
    await p.waitForSelector('#homeView', { state: 'visible' });

    // Testa na janela mínima 940x720
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setContentSize(940, 720);
    });

    const initialGames = await p.evaluate(() => localStorage.getItem('games'));
    const initialRating = await p.evaluate(() => localStorage.getItem('rating'));

    await p.click('#duelNav');
    await p.waitForSelector('#duelDialog', { state: 'visible' });

    // Preserva default Carlsen x Supi e mantém selects nativos com todas options
    assert.strictEqual(await p.$eval('#duelWhite', el => el.value), 'carlsen');
    assert.strictEqual(await p.$eval('#duelBlack', el => el.value), 'supi');
    assert.strictEqual(await p.$$eval('#duelWhite option', els => els.length), duelProfiles.length);
    assert.strictEqual(await p.$$eval('#duelBlack option', els => els.length), duelProfiles.length);

    // Abre o seletor avançado
    await p.waitForSelector('#duelRosterOpen', { state: 'visible' });
    await p.click('#duelRosterOpen');
    await p.waitForSelector('#duelRosterDialog', { state: 'visible' });

    // Verifica contagem, seleção atual e zero imagens quebradas/inexistentes para novos perfis
    assert.ok((await p.$eval('#duelRosterCount', el => el.textContent.trim())).length > 0);
    assert.match(await p.$eval('#duelRosterWhiteSummary', el => el.textContent), /Carlsen/);
    assert.match(await p.$eval('#duelRosterBlackSummary', el => el.textContent), /Supi/);
    const rosterOnlyImgs = await p.$$eval('#duelRosterList .dr-row[data-roster-only="true"] img', els => els.length);
    assert.strictEqual(rosterOnlyImgs, 0, 'Novos jogadores não devem renderizar <img> de retrato inexistente');

    // Verifica encaixe visual na janela 940x720 sem estouro horizontal
    const fitLight = await p.evaluate(() => {
      const dlg = document.getElementById('duelRosterDialog');
      const list = document.getElementById('duelRosterList');
      const rect = dlg.getBoundingClientRect();
      return {
        fitsW: rect.left >= 0 && rect.right <= window.innerWidth + 1,
        fitsH: rect.top >= 0 && rect.bottom <= window.innerHeight + 1,
        noOverflowX: list.scrollWidth <= list.clientWidth + 2
      };
    });
    assert.strictEqual(fitLight.fitsW, true, 'Dialog do elenco excedeu largura em 940x720');
    assert.strictEqual(fitLight.fitsH, true, 'Dialog do elenco excedeu altura em 940x720');
    assert.strictEqual(fitLight.noOverflowX, true, 'Lista do elenco apresentou rolagem horizontal');

    // Testa filtro por torneio quando houver eventos no elenco
    const sampleEvent = newWhite[7].events?.[0] || '';
    if (sampleEvent) {
      const eventMembers = new Set(
        duelProfiles
          .filter(pr => Array.isArray(pr[7].events) && pr[7].events.includes(sampleEvent))
          .map(pr => pr[7].id)
      );
      await p.selectOption('#duelRosterEvent', sampleEvent);
      const filteredRows = await p.$$eval('#duelRosterList .dr-row', els => els.map(el => el.dataset.playerId));
      assert.ok(filteredRows.length > 0, `Filtro por evento "${sampleEvent}" deveria listar jogadores`);
      assert.ok(
        filteredRows.every(id => eventMembers.has(id)),
        `Filtro por evento "${sampleEvent}" listou jogador fora do evento`
      );
      await p.fill('#duelRosterSearch', normalizeSearchText(newWhite[0]));
      const combinedRows = await p.$$eval('#duelRosterList .dr-row', els => els.map(el => el.dataset.playerId));
      assert.ok(combinedRows.includes(newWhiteId), `Busca + evento "${sampleEvent}" deveria incluir ${newWhiteId}`);
      await p.click('#duelRosterClear');
    }

    // Busca sem acentos e seleciona novo jogador para as Brancas
    await p.fill('#duelRosterSearch', normalizeSearchText(newWhite[0]));
    const whitePickSel = `#duelRosterList button[data-pick-side="w"][data-player-id=${JSON.stringify(newWhiteId)}]`;
    await p.waitForSelector(whitePickSel, { state: 'visible' });
    await p.click(whitePickSel);
    assert.strictEqual(await p.$eval('#duelWhite', el => el.value), newWhiteId);
    assert.strictEqual(await p.$eval('#duelWhiteName', el => el.textContent.trim()), newWhite[0]);
    assert.strictEqual(await p.$eval(whitePickSel, el => el.getAttribute('aria-pressed')), 'true');

    // Busca sem acentos e seleciona novo jogador para as Pretas
    await p.fill('#duelRosterSearch', normalizeSearchText(newBlack[0]));
    const blackPickSel = `#duelRosterList button[data-pick-side="b"][data-player-id=${JSON.stringify(newBlackId)}]`;
    await p.waitForSelector(blackPickSel, { state: 'visible' });
    await p.click(blackPickSel);
    assert.strictEqual(await p.$eval('#duelBlack', el => el.value), newBlackId);
    assert.strictEqual(await p.$eval('#duelBlackName', el => el.textContent.trim()), newBlack[0]);
    assert.strictEqual(await p.$eval(blackPickSel, el => el.getAttribute('aria-pressed')), 'true');

    // Verifica tema escuro no dialog filho
    const prevTheme = await p.evaluate(() => {
      const prev = document.documentElement.dataset.uiTheme || '';
      document.documentElement.dataset.uiTheme = 'dark';
      return prev;
    });
    const darkBg = await p.$eval('#duelRosterDialog', el => getComputedStyle(el).backgroundColor);
    assert.ok(darkBg && darkBg !== 'rgba(0, 0, 0, 0)');
    await p.evaluate(prev => {
      if (prev) document.documentElement.dataset.uiTheme = prev;
      else delete document.documentElement.dataset.uiTheme;
    }, prevTheme);

    // Fecha o dialog filho preservando o dialog principal do duelo aberto
    await p.click('#duelRosterDone');
    await p.waitForSelector('#duelRosterDialog', { state: 'hidden' });
    await p.waitForSelector('#duelDialog', { state: 'visible' });

    // Swap nativo continua funcionando com os novos jogadores
    await p.click('#duelSwap');
    assert.strictEqual(await p.$eval('#duelWhite', el => el.value), newBlackId);
    assert.strictEqual(await p.$eval('#duelBlack', el => el.value), newWhiteId);
    await p.click('#duelSwap');
    assert.strictEqual(await p.$eval('#duelWhite', el => el.value), newWhiteId);
    assert.strictEqual(await p.$eval('#duelBlack', el => el.value), newBlackId);

    for (const side of ['White','Black']) {
      await p.click('#duelScout'+side);
      await p.waitForSelector('#duelScout[open] .ds-move');
      const name = await p.locator('#duel'+side+'Name').innerText();
      assert.equal(await p.innerText('#duelScoutTitle'), name);
      assert.equal(await p.locator('#duelScout .ds-box').count(), 5);
      await p.keyboard.press('Escape');
      await p.waitForSelector('#duelScout', {state: 'hidden'});
      assert(await p.locator('#duelDialog').isVisible());
    }

    // Botão deve sumir durante a partida e reaparecer ao reiniciar
    await p.click('#duelStart');
    await p.waitForSelector('#duelWhite:disabled', { state:'attached' });
    assert.strictEqual(await p.locator('#duelRosterOpen').isHidden(), true, 'Botão do elenco deve sumir em partida');

    await p.click('#duelPause');
    await p.click('#duelReset');
    await p.waitForSelector('#duelWhite:enabled');
    await p.waitForSelector('#duelRosterOpen', { state: 'visible' });

    await p.click('#duelClose');
    await p.waitForSelector('#duelDialog', { state: 'hidden' });

    assert.strictEqual(await p.evaluate(() => localStorage.getItem('games')), initialGames);
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('rating')), initialRating);
    assert.strictEqual(errors.length, 0, `Erros inesperados na página: ${errors.join('; ')}`);

    console.log('DUEL ROSTER OK');
  } finally {
    await app.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

async function run() {
  const { duelProfiles, normalizeSearchText } = await runUnitChecks();
  await runElectronChecks(duelProfiles, normalizeSearchText);
}

run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
