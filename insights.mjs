import { dueTasks } from './spacing.mjs';
import { buildInsightsModel, esc, MIN_SAMPLE_FOR_CONCLUSIONS } from './insights-model.mjs';

let activeCleanup = null;

const GRADE_BADGE_HTML = {
  'Genial': '!!',
  'Grande lance': '!',
  'Melhor lance': '★',
  'Excelente': '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88"/><path d="M7 10v12"/></svg>',
  'Bom': '✓',
  'Lance de livro': '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v16"/><path d="M20 19a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2l-4 0a5 5 0 0 0-4 2 5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/></svg>',
  'Imprecisão': '!?',
  'Erro': '?',
  'Chance perdida': '×',
  'Erro grave': '??'
};

const EMPTY_ILLUSTRATION_SVG = `
  <svg class="ins-empty-svg" aria-hidden="true" viewBox="0 0 160 112" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="8" y="12" width="144" height="88" rx="14" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5" fill="currentColor" fill-opacity="0.04"/>
    <line x1="24" y1="36" x2="136" y2="36" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 4"/>
    <line x1="24" y1="58" x2="136" y2="58" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 4"/>
    <line x1="24" y1="80" x2="136" y2="80" stroke="currentColor" stroke-opacity="0.12" stroke-dasharray="3 4"/>
    <path d="M26 78 L52 66 L76 70 L104 44 L132 32" stroke="var(--ins-accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="26" cy="78" r="3.5" fill="var(--ins-accent)"/>
    <circle cx="52" cy="66" r="3.5" fill="var(--ins-accent)"/>
    <circle cx="76" cy="70" r="3.5" fill="var(--ins-accent)"/>
    <circle cx="104" cy="44" r="3.5" fill="var(--ins-accent)"/>
    <circle cx="132" cy="32" r="5" fill="var(--ins-accent)" stroke="var(--ins-card)" stroke-width="2"/>
  </svg>
`;

function clampPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function fmtPct(value) {
  return value === null || !Number.isFinite(value) ? '—' : `${Math.round(value)}%`;
}

function fmtSigned(value) {
  if (value === null || !Number.isFinite(value)) return '—';
  const r = Math.round(value);
  if (r > 0) return `+${r}`;
  return String(r);
}

function fmtDec(value) {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(1).replace('.', ',');
}

function fmtShortDate(ts) {
  if (typeof ts !== 'number' || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function outcomeWord(score) {
  if (score === 1) return 'Vitória';
  if (score === 0.5) return 'Empate';
  if (score === 0) return 'Derrota';
  return 'Partida';
}

function plural(n, singular, pluralWord) {
  return `${n} ${n === 1 ? singular : pluralWord}`;
}

function readDueErrorsCount() {
  try {
    const queue = JSON.parse(localStorage.getItem('missed') || '{}');
    const intervals = JSON.parse(localStorage.getItem('intervals') || '{}');
    if (!queue || typeof queue !== 'object') return 0;
    return dueTasks(queue, intervals && typeof intervals === 'object' ? intervals : {}).length;
  } catch {
    return 0;
  }
}

function buildWdlBar(wins, draws, losses) {
  const total = wins + draws + losses;
  if (total <= 0) {
    return '<div class="ins-wdl-bar is-empty" aria-hidden="true"></div>';
  }
  const wPct = (wins / total) * 100;
  const dPct = (draws / total) * 100;
  const lPct = Math.max(0, 100 - wPct - dPct);
  return `
    <div class="ins-wdl-bar" role="img" aria-label="${esc(`${wins} vitórias, ${draws} empates, ${losses} derrotas`)}">
      ${wins > 0 ? `<span class="seg-w" style="width:${clampPct(wPct).toFixed(2)}%"></span>` : ''}
      ${draws > 0 ? `<span class="seg-d" style="width:${clampPct(dPct).toFixed(2)}%"></span>` : ''}
      ${losses > 0 ? `<span class="seg-l" style="width:${clampPct(lPct).toFixed(2)}%"></span>` : ''}
    </div>
  `;
}

function describeChartPoint(point) {
  if (!point) return '';
  if (point.kind === 'start') {
    const datePart = point.date ? ` · ${fmtShortDate(point.date)}` : '';
    return `Ponto inicial: ${point.rating} pontos${datePart}`;
  }
  const datePart = point.date ? `${fmtShortDate(point.date)} · ` : '';
  const deltaPart = point.delta !== null ? ` (${fmtSigned(point.delta)})` : '';
  return `${datePart}${outcomeWord(point.score)} contra ${point.botName} · Rating ${point.rating}${deltaPart}`;
}

function renderRatingChart(ratingSeries) {
  if (ratingSeries.isTrainingOnly) {
    return `
      <div class="ins-chart-empty">
        <strong>Partidas de treino não alteram seu rating</strong>
        <p>Selecione <em>Pontuadas</em> ou <em>Todas</em> nos filtros acima para visualizar sua curva cronológica de rating.</p>
      </div>
    `;
  }

  const pts = ratingSeries.points;
  if (!pts.length) {
    return `
      <div class="ins-chart-empty">
        <strong>Sem partidas pontuadas neste recorte</strong>
        <p>Seu rating atual é <b>${esc(ratingSeries.currentRating)}</b>. Jogue uma partida sem dica ou voltar para registrar o primeiro ponto da curva.</p>
      </div>
    `;
  }

  const W = 640;
  const H = 192;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const rawMin = ratingSeries.minRating;
  const rawMax = ratingSeries.maxRating;
  const rawSpan = rawMax - rawMin;
  const margin = Math.max(10, Math.round(rawSpan * 0.16));
  const yMin = Math.floor((rawMin - margin) / 5) * 5;
  const yMax = Math.ceil((rawMax + margin) / 5) * 5;
  const ySpan = Math.max(10, yMax - yMin);
  const yMid = Math.round((yMin + yMax) / 2);

  const count = pts.length;
  const coords = pts.map((pt, i) => {
    const x = count === 1 ? padL + innerW / 2 : padL + (i / (count - 1)) * innerW;
    const y = padT + (1 - (pt.rating - yMin) / ySpan) * innerH;
    return {
      ...pt,
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1))
    };
  });

  const linePoints = coords.map(c => `${c.x},${c.y}`).join(' ');
  const baseY = (padT + innerH).toFixed(1);
  const areaPoints = `${coords[0].x},${baseY} ${linePoints} ${coords[coords.length - 1].x},${baseY}`;

  const yTicks = [
    { val: yMax, y: padT },
    { val: yMid, y: padT + innerH / 2 },
    { val: yMin, y: padT + innerH }
  ];

  const firstLabel = pts[0].date ? fmtShortDate(pts[0].date) : 'Início';
  const lastLabel = pts[pts.length - 1].date ? fmtShortDate(pts[pts.length - 1].date) : 'Atual';
  const showAllDots = coords.length <= 28;
  const step = showAllDots ? 1 : Math.ceil(coords.length / 24);
  const peakIdx = ratingSeries.ratedSample >= 3 && ratingSeries.peakPoint ? ratingSeries.peakPoint.index : -1;

  const dotsHtml = coords.map((c, idx) => {
    const isEnd = idx === coords.length - 1;
    const isStart = idx === 0;
    const isPeak = idx === peakIdx;
    if (!showAllDots && !isEnd && !isStart && !isPeak && idx % step !== 0) return '';
    const r = isEnd ? 5 : isPeak ? 4.5 : 3.5;
    const cls = isEnd ? 'ins-dot is-latest' : isPeak ? 'ins-dot is-peak' : isStart ? 'ins-dot is-start' : 'ins-dot';
    const tip = describeChartPoint(c);
    return `
      <circle
        class="${cls}"
        cx="${c.x}"
        cy="${c.y}"
        r="${r}"
        tabindex="0"
        role="button"
        aria-label="${esc(tip)}"
        data-chart-idx="${idx}"
      ><title>${esc(tip)}</title></circle>
    `;
  }).join('');

  const netTone = ratingSeries.netDelta > 0 ? 'is-pos' : ratingSeries.netDelta < 0 ? 'is-neg' : 'is-flat';
  const latestText = describeChartPoint(pts[pts.length - 1]);

  return `
    <div class="ins-chart-meta">
      <span>Início <b>${esc(ratingSeries.startRating)}</b> → Atual <b>${esc(ratingSeries.endRating)}</b></span>
      <span class="ins-delta-pill ${netTone}">${esc(fmtSigned(ratingSeries.netDelta))} pts</span>
      ${ratingSeries.peakPoint ? `<span class="ins-chart-peak">Pico <b>${esc(ratingSeries.peakPoint.rating)}</b></span>` : ''}
      <span class="ins-sample-chip">${esc(plural(ratingSeries.ratedSample, 'partida pontuada', 'partidas pontuadas'))}</span>
    </div>
    <div class="ins-svg-wrap">
      <svg class="ins-rating-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Evolução de rating de ${ratingSeries.startRating} para ${ratingSeries.endRating} em ${plural(ratingSeries.ratedSample, 'partida pontuada', 'partidas pontuadas')}`)}">
        <defs>
          <linearGradient id="insRatingAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--ins-accent)" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="var(--ins-accent)" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${yTicks.map(t => `
          <line class="ins-grid-line" x1="${padL}" y1="${t.y.toFixed(1)}" x2="${W - padR}" y2="${t.y.toFixed(1)}"/>
          <text class="ins-axis-label" x="${padL - 8}" y="${(t.y + 4).toFixed(1)}" text-anchor="end">${esc(t.val)}</text>
        `).join('')}
        <polygon class="ins-area" points="${areaPoints}" fill="url(#insRatingAreaGrad)"/>
        <polyline class="ins-line" points="${linePoints}" fill="none"/>
        ${dotsHtml}
        <text class="ins-axis-label" x="${padL}" y="${H - 8}" text-anchor="start">${esc(firstLabel)}</text>
        <text class="ins-axis-label" x="${W - padR}" y="${H - 8}" text-anchor="end">${esc(lastLabel)}</text>
      </svg>
    </div>
    <div id="insightsChartDetail" class="ins-chart-detail" aria-live="polite">${esc(latestText)}</div>
  `;
}

function renderColorCard(label, glyph, stats) {
  if (stats.total === 0) {
    return `
      <div class="ins-color-card is-empty">
        <div class="ins-color-head">
          <span class="ins-color-title"><i aria-hidden="true">${glyph}</i> ${esc(label)}</span>
          <span class="ins-sample-chip">0 partidas</span>
        </div>
        <p class="ins-muted-sm">Ainda sem partidas de ${esc(label.toLowerCase())} neste filtro.</p>
      </div>
    `;
  }

  return `
    <div class="ins-color-card">
      <div class="ins-color-head">
        <span class="ins-color-title"><i aria-hidden="true">${glyph}</i> ${esc(label)}</span>
        <span class="ins-sample-chip">${esc(plural(stats.total, 'partida', 'partidas'))}${stats.lowSample ? ' · pouca amostra' : ''}</span>
      </div>
      ${buildWdlBar(stats.wins, stats.draws, stats.losses)}
      <div class="ins-color-nums">
        <div>
          <small>Aproveitamento</small>
          <strong>${esc(fmtPct(stats.scoreRate))}</strong>
        </div>
        <div>
          <small>Vitórias</small>
          <strong>${esc(fmtPct(stats.winRate))}</strong>
        </div>
        <div>
          <small>Precisão${stats.accuracySample ? ` (${stats.accuracySample})` : ''}</small>
          <strong>${esc(fmtPct(stats.avgAccuracy))}</strong>
        </div>
      </div>
      <div class="ins-color-wdl">${stats.wins}V · ${stats.draws}E · ${stats.losses}D</div>
    </div>
  `;
}

function renderNextTrainingCard(nextTraining) {
  if (!nextTraining) return '';
  const hasSecondary = Boolean(nextTraining.secondaryAction);
  return `
    <section id="insightsNextTraining" class="ins-hero-card" aria-label="Seu próximo treino">
      <div class="ins-hero-copy">
        <div class="ins-hero-badges">
          <span class="ins-hero-eyebrow">Seu próximo treino</span>
          <span class="ins-hero-tag">${esc(nextTraining.badge)}</span>
        </div>
        <h3>${esc(nextTraining.title)}</h3>
        <p>${esc(nextTraining.explanation)}</p>
        <small class="ins-hero-sample">${esc(nextTraining.sampleNote)}</small>
      </div>
      <div class="ins-hero-actions">
        <button type="button" id="insightsPrimaryAction" class="ins-btn-primary" data-hero-action="primary">
          ${esc(nextTraining.primaryAction.label)}
        </button>
        ${hasSecondary ? `
          <button type="button" id="insightsSecondaryAction" class="ins-btn-secondary" data-hero-action="secondary">
            ${esc(nextTraining.secondaryAction.label)}
          </button>
        ` : ''}
      </div>
    </section>
  `;
}

function renderOverviewTab(model) {
  const { summary, ratingSeries, byColor, nextTraining } = model;
  const deltaTone = summary.netDelta > 0 ? 'is-pos' : summary.netDelta < 0 ? 'is-neg' : 'is-flat';

  return `
    ${renderNextTrainingCard(nextTraining)}

    <section class="ins-kpi-grid" aria-label="Resumo geral">
      <article class="ins-kpi-card">
        <span class="ins-kpi-label">Resultado (V · E · D)</span>
        <strong class="ins-kpi-val">${summary.wins}V · ${summary.draws}E · ${summary.losses}D</strong>
        <small class="ins-kpi-sub">Taxa de vitórias ${esc(fmtPct(summary.winRate))} · ${esc(plural(summary.total, 'partida', 'partidas'))}</small>
      </article>
      <article class="ins-kpi-card">
        <span class="ins-kpi-label">Aproveitamento</span>
        <strong class="ins-kpi-val">${esc(fmtPct(summary.scoreRate))}</strong>
        ${buildWdlBar(summary.wins, summary.draws, summary.losses)}
        <small class="ins-kpi-sub">Vitória = 1 pt · Empate = 0,5 pt</small>
      </article>
      <article class="ins-kpi-card">
        <span class="ins-kpi-label">Precisão média</span>
        <strong class="ins-kpi-val">${esc(fmtPct(summary.avgAccuracy))}</strong>
        <small class="ins-kpi-sub">${summary.accuracySample > 0
          ? `Válida em ${plural(summary.accuracySample, 'partida revisada', 'partidas revisadas')}`
          : 'Nenhuma partida revisada neste recorte'}</small>
      </article>
      <article class="ins-kpi-card">
        <span class="ins-kpi-label">Variação de rating</span>
        <strong class="ins-kpi-val">
          ${esc(ratingSeries.currentRating)}
          ${summary.netDelta !== null ? `<em class="ins-delta-inline ${deltaTone}">${esc(fmtSigned(summary.netDelta))}</em>` : ''}
        </strong>
        <small class="ins-kpi-sub">${summary.ratedCount > 0
          ? `${plural(summary.ratedCount, 'pontuada', 'pontuadas')}${summary.trainingCount ? ` · ${plural(summary.trainingCount, 'treino', 'treinos')}` : ''}`
          : `${plural(summary.trainingCount, 'treino sem pontos', 'treinos sem pontos')}`}</small>
      </article>
    </section>

    <div class="ins-overview-split">
      <section class="ins-panel" aria-label="Evolução do rating">
        <div class="ins-panel-head">
          <div>
            <h3>Evolução do rating</h3>
            <p>Reconstruído em ordem cronológica a partir do seu rating atual e dos ganhos/perdas reais.</p>
          </div>
        </div>
        ${renderRatingChart(ratingSeries)}
      </section>

      <section class="ins-panel" aria-label="Desempenho por cor">
        <div class="ins-panel-head">
          <div>
            <h3>Por cor</h3>
            <p>Compare seus resultados jogando de Brancas e de Pretas.</p>
          </div>
        </div>
        <div class="ins-color-stack">
          ${renderColorCard('Brancas', '♔', byColor.w)}
          ${renderColorCard('Pretas', '♚', byColor.b)}
        </div>
      </section>
    </div>
  `;
}

function renderOpeningsTab(model, state) {
  const { openings, reviewCandidates } = model;
  let rows = openings.rows.slice();

  if (state.openingColor === 'w' || state.openingColor === 'b') {
    rows = rows.filter(r => r.side === state.openingColor);
  }

  if (state.openingSort === 'worst') {
    rows.sort((a, b) => (a.scoreRate ?? 101) - (b.scoreRate ?? 101) || b.games - a.games);
  } else if (state.openingSort === 'best') {
    rows.sort((a, b) => (b.scoreRate ?? -1) - (a.scoreRate ?? -1) || b.games - a.games);
  } else {
    rows.sort((a, b) => b.games - a.games || (b.scoreRate ?? -1) - (a.scoreRate ?? -1));
  }

  const unreviewedNotice = openings.unidentifiedGames > 0 ? `
    <div class="ins-inline-note">
      <span>${esc(plural(openings.unidentifiedGames, 'partida ainda não tem abertura identificada', 'partidas ainda não têm abertura identificada'))} (partidas sem revisão ou encerradas na posição inicial).</span>
      ${reviewCandidates[0] ? `<button type="button" class="ins-link-btn" data-review-candidate="0">Revisar agora</button>` : ''}
    </div>
  ` : '';

  const listHtml = rows.length
    ? `
      <div class="ins-openings-list" role="list">
        ${rows.map(row => {
          const sideLabel = row.side === 'b' ? 'Pretas' : 'Brancas';
          const sideGlyph = row.side === 'b' ? '♚' : '♔';
          const scoreTone = row.lowSample
            ? 'is-neutral'
            : (row.scoreRate >= 60 ? 'is-good' : row.scoreRate < 45 ? 'is-warn' : 'is-neutral');
          return `
            <article class="ins-opening-row" role="listitem">
              <div class="ins-op-main">
                <div class="ins-op-badges">
                  <span class="ins-side-pill is-${row.side}"><i aria-hidden="true">${sideGlyph}</i> ${esc(sideLabel)}</span>
                  ${row.eco ? `<span class="ins-eco-pill">${esc(row.eco)}</span>` : ''}
                  <span class="ins-sample-chip">${esc(plural(row.games, 'partida', 'partidas'))}${row.lowSample ? ' · pouca amostra' : ''}</span>
                </div>
                <strong class="ins-op-name">${esc(row.name)}</strong>
                ${row.variants.length ? `<small class="ins-op-variants">${esc(row.variants.join(' · '))}</small>` : ''}
              </div>
              <div class="ins-op-stats">
                <div class="ins-op-bar-col">
                  ${buildWdlBar(row.wins, row.draws, row.losses)}
                  <span class="ins-op-wdl">${row.wins}V · ${row.draws}E · ${row.losses}D</span>
                </div>
                <div class="ins-op-metric ${scoreTone}">
                  <small>Aproveit.</small>
                  <strong>${esc(fmtPct(row.scoreRate))}</strong>
                </div>
                <div class="ins-op-metric">
                  <small>Precisão${row.accuracySample ? ` (${row.accuracySample})` : ''}</small>
                  <strong>${esc(fmtPct(row.avgAccuracy))}</strong>
                </div>
              </div>
              <div class="ins-op-action">
                <button
                  type="button"
                  class="ins-train-op-btn"
                  data-train-query="${esc(row.mentorQuery)}"
                  data-train-color="${row.side}"
                  title="${esc(`Abrir Professor com ${row.eco || row.name} de ${sideLabel}`)}"
                >
                  ${row.eco ? `Treinar ${esc(row.eco)}` : 'Treinar'}
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `
    : `
      <div class="ins-section-empty">
        <strong>Nenhuma abertura registrada neste recorte</strong>
        <p>${openings.rows.length > 0
          ? 'Nenhuma abertura encontrada para a cor selecionada.'
          : 'Revise uma partida para que o Roque identifique o código ECO e a abertura jogada — ou explore aberturas direto com os professores.'}</p>
        <div class="ins-empty-actions">
          ${reviewCandidates[0] && openings.rows.length === 0 ? `<button type="button" class="ins-btn-primary" data-review-candidate="0">Revisar última partida</button>` : ''}
          <button type="button" class="ins-btn-secondary" data-train-query="" data-train-color="${state.openingColor === 'b' ? 'b' : 'w'}">Explorar aberturas</button>
        </div>
      </div>
    `;

  return `
    <section class="ins-panel" aria-label="Desempenho em aberturas">
      <div class="ins-openings-toolbar">
        <div>
          <h3>Desempenho em aberturas</h3>
          <p>${esc(plural(openings.identifiedGames, 'partida com abertura identificada', 'partidas com abertura identificada'))} · clique em Treinar para praticar a linha com o professor.</p>
        </div>
        <div class="ins-op-controls">
          <div class="ins-seg-group" role="group" aria-label="Filtrar aberturas por cor">
            <button type="button" data-op-color="all" aria-pressed="${state.openingColor === 'all'}">Todas</button>
            <button type="button" data-op-color="w" aria-pressed="${state.openingColor === 'w'}">♔ Brancas</button>
            <button type="button" data-op-color="b" aria-pressed="${state.openingColor === 'b'}">♚ Pretas</button>
          </div>
          <select id="insightsOpeningSort" class="ins-select" aria-label="Ordenar aberturas">
            <option value="games" ${state.openingSort === 'games' ? 'selected' : ''}>Mais jogadas</option>
            <option value="worst" ${state.openingSort === 'worst' ? 'selected' : ''}>Menor aproveitamento</option>
            <option value="best" ${state.openingSort === 'best' ? 'selected' : ''}>Maior aproveitamento</option>
          </select>
        </div>
      </div>
      ${unreviewedNotice}
      ${listHtml}
    </section>
  `;
}

function renderGradeRow(row, maxCount) {
  const badge = GRADE_BADGE_HTML[row.key] || '';
  const width = maxCount > 0 ? clampPct((row.count / maxCount) * 100) : 0;
  return `
    <div class="ins-grade-row">
      <div class="ins-grade-id">
        <i class="ins-gem" style="background-color:${esc(row.color)}" aria-hidden="true">${badge}</i>
        <span>${esc(row.title)}</span>
      </div>
      <div class="ins-grade-bar-wrap" aria-hidden="true">
        <span class="ins-grade-bar" style="width:${width.toFixed(1)}%;background-color:${esc(row.color)}"></span>
      </div>
      <div class="ins-grade-nums">
        <strong>${esc(row.count)}</strong>
        <small>${row.perGame !== null ? `${esc(fmtDec(row.perGame))}/jogo` : '—'}</small>
      </div>
    </div>
  `;
}

function renderPhasesTab(model) {
  const { phases, movePatterns, reviewCandidates } = model;

  const phasesCardsHtml = phases.list.map(phase => {
    const isWeakest = phases.weakest && phases.weakest.index === phase.index;
    const isStrongest = phases.strongest && phases.strongest.index === phase.index;
    const tag = isWeakest
      ? '<span class="ins-phase-flag is-warn">Maior espaço de ganho</span>'
      : isStrongest
        ? '<span class="ins-phase-flag is-good">Ponto forte</span>'
        : phase.lowSample
          ? '<span class="ins-phase-flag is-muted">Pouca amostra</span>'
          : '';
    return `
      <article class="ins-phase-card ${isWeakest ? 'is-focus' : ''}">
        <div class="ins-phase-top">
          <div>
            <strong>${esc(phase.label)}</strong>
            <small>${esc(phase.rangeLabel)}</small>
          </div>
          ${tag}
        </div>
        <div class="ins-phase-score">${esc(fmtPct(phase.avg))}</div>
        <div class="ins-phase-track" aria-hidden="true">
          <span class="ins-phase-fill" style="width:${phase.avg !== null ? clampPct(phase.avg).toFixed(1) : 0}%"></span>
        </div>
        <div class="ins-phase-foot">
          <span class="ins-sample-chip">${phase.sample > 0 ? esc(plural(phase.sample, 'partida', 'partidas')) : 'Sem dados'}</span>
          <p>${esc(phase.tip)}</p>
        </div>
      </article>
    `;
  }).join('');

  let patternsHtml = '';
  if (movePatterns.sample === 0) {
    patternsHtml = `
      <div class="ins-section-empty">
        <strong>Sem dados individuais de lances ainda</strong>
        <p>Partidas antigas ou ainda não revisadas não têm contagem detalhada de erros e lances geniais. Revise uma partida até o fim para preencher este painel.</p>
        ${reviewCandidates[0] ? `
          <div class="ins-empty-actions">
            <button type="button" class="ins-btn-primary" data-review-candidate="0">Revisar contra ${esc(reviewCandidates[0].botName)}</button>
          </div>
        ` : ''}
      </div>
    `;
  } else {
    const maxError = Math.max(1, ...movePatterns.errorRows.map(r => r.count));
    const maxHighlight = Math.max(1, ...movePatterns.highlightRows.map(r => r.count));
    patternsHtml = `
      <div class="ins-patterns-summary">
        <div class="ins-mini-stat">
          <span>Lances geniais (!!)</span>
          <strong>${esc(movePatterns.brilliantTotal)}</strong>
        </div>
        <div class="ins-mini-stat">
          <span>Destaques (!! / ! / ★)</span>
          <strong>${esc(movePatterns.highlightsTotal)}</strong>
        </div>
        <div class="ins-mini-stat">
          <span>Erros decisivos / jogo</span>
          <strong>${esc(fmtDec(movePatterns.mistakesPerGame))}</strong>
        </div>
        <div class="ins-mini-stat">
          <span>Base avaliada</span>
          <strong>${esc(plural(movePatterns.sample, 'jogo', 'jogos'))} · ${esc(movePatterns.totalMoves)} lances</strong>
        </div>
      </div>
      <div class="ins-patterns-grid">
        <div class="ins-grade-box">
          <h4>Padrões de erros</h4>
          ${movePatterns.errorRows.map(r => renderGradeRow(r, maxError)).join('')}
        </div>
        <div class="ins-grade-box">
          <h4>Qualidade e lances geniais</h4>
          ${movePatterns.highlightRows.map(r => renderGradeRow(r, maxHighlight)).join('')}
        </div>
      </div>
    `;
  }

  const candidatesHtml = reviewCandidates.length ? `
    <section class="ins-panel" aria-label="Partidas recomendadas para revisão">
      <div class="ins-panel-head">
        <div>
          <h3>Partidas úteis para revisar agora</h3>
          <p>Revise partidas antigas para completar seus dados ou reabra jogos com erros decisivos.</p>
        </div>
      </div>
      <div class="ins-candidates-grid">
        ${reviewCandidates.map((cand, idx) => `
          <button type="button" class="ins-cand-card" data-review-candidate="${idx}">
            <div class="ins-cand-top">
              <strong>${esc(cand.botName)}</strong>
              <span class="ins-cand-tag">${esc(cand.tag)}</span>
            </div>
            <div class="ins-cand-meta">
              <span>${esc(fmtShortDate(cand.date) || 'Sem data')}</span>
              <span>·</span>
              <span>${esc(outcomeWord(cand.score))}</span>
              ${cand.accuracy !== null ? `<span>·</span><span>${esc(Math.round(cand.accuracy))}%</span>` : ''}
            </div>
            <small>${esc(cand.reason)}</small>
          </button>
        `).join('')}
      </div>
    </section>
  ` : '';

  return `
    <section class="ins-panel" aria-label="Precisão por fase da partida">
      <div class="ins-panel-head">
        <div>
          <h3>Precisão por fase da revisão</h3>
          <p>Fases divididas como na revisão do Roque: primeiros 8 pares (abertura), 22 pares seguintes (meio-jogo) e lance 31+ (final). Ausências nunca contam como zero.</p>
        </div>
        ${!phases.enoughSampleForComparison && phases.anyData
          ? `<span class="ins-sample-chip">Comparação firme a partir de ${MIN_SAMPLE_FOR_CONCLUSIONS} jogos/fase</span>`
          : ''}
      </div>
      <div class="ins-phases-grid">${phasesCardsHtml}</div>
    </section>

    <section class="ins-panel" aria-label="Padrões de erros e lances geniais">
      <div class="ins-panel-head">
        <div>
          <h3>Padrões de erros e lances geniais</h3>
          <p>Classificação oficial da revisão do Stockfish nos seus próprios lances.</p>
        </div>
        ${movePatterns.sample > 0 ? `<span class="ins-sample-chip">${esc(plural(movePatterns.sample, 'partida com detalhes', 'partidas com detalhes'))}${movePatterns.lowSample ? ' · pouca amostra' : ''}</span>` : ''}
      </div>
      ${patternsHtml}
    </section>

    ${candidatesHtml}
  `;
}

function renderEmptyState() {
  return `
    <section id="insightsEmptyState" class="ins-empty-card" aria-label="Sem partidas registradas">
      ${EMPTY_ILLUSTRATION_SVG}
      <span class="ins-hero-eyebrow">Painel pronto para começar</span>
      <h3>Suas estatísticas pessoais começam na primeira partida</h3>
      <p>Tudo fica salvo localmente no seu dispositivo, 100% offline. Jogue contra um bot e revise a partida para acompanhar sua evolução real sem achismos.</p>
      <div class="ins-empty-pillars">
        <div><strong>Curva de rating</strong><span>Evolução real por período e tipo de partida.</span></div>
        <div><strong>Aberturas por cor</strong><span>Aproveitamento com Brancas, Pretas e treino direto por ECO.</span></div>
        <div><strong>Fases e padrões</strong><span>Abertura, meio-jogo, final, erros e lances geniais.</span></div>
      </div>
      <button type="button" id="insightsEmptyPlay" class="ins-btn-primary" data-empty-play="1">
        Jogar primeira partida
      </button>
    </section>
  `;
}

function renderFilteredEmptyState(model) {
  return `
    <section class="ins-empty-card is-compact" aria-label="Nenhuma partida no filtro">
      <span class="ins-hero-eyebrow">Filtro atual sem partidas</span>
      <h3>Nenhuma partida corresponde a este recorte</h3>
      <p>Você tem <strong>${esc(plural(model.totalAllGames, 'partida registrada', 'partidas registradas'))}</strong> no histórico geral, mas nenhuma se encaixa no período e tipo selecionados.</p>
      <button type="button" id="insightsResetFilters" class="ins-btn-primary" data-hero-action="primary">
        Ver todas as partidas
      </button>
    </section>
  `;
}

export function openInsights({ bots = [], historyList = [], rating, onReview } = {}) {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  if (!modal || !content) return null;

  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  const resolvedRating = Number.isFinite(Number(rating))
    ? Math.round(Number(rating))
    : Number(localStorage.getItem('rating') || 800);

  const state = {
    tab: 'overview',      // 'overview' | 'openings' | 'phases'
    period: 'all',        // '7' | '30' | 'all'
    mode: 'all',          // 'all' | 'rated' | 'training'
    openingColor: 'all',  // 'all' | 'w' | 'b'
    openingSort: 'games'  // 'games' | 'worst' | 'best'
  };

  let closed = false;
  let currentModel = null;

  function cleanup() {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown);
    if (activeCleanup === cleanup) activeCleanup = null;
  }

  function transitionAfterClose(fn) {
    if (typeof fn !== 'function') return;
    if (modal.open) {
      modal.addEventListener('close', () => {
        try { fn(); } catch (err) { console.error(err); }
      }, { once: true });
      modal.close();
    } else {
      fn();
    }
  }

  function triggerReview(entry) {
    if (!entry) return;
    transitionAfterClose(() => {
      if (typeof onReview === 'function') {
        onReview(entry);
      } else {
        import('./replay.mjs').then(({ review }) => review(entry)).catch(err => console.error(err));
      }
    });
  }

  function triggerMentor(query = '', color = 'w') {
    const safeColor = color === 'b' ? 'b' : 'w';
    const safeQuery = String(query || '').trim();
    transitionAfterClose(() => {
      import('./mentor.mjs')
        .then(({ openMentor }) => openMentor({ query: safeQuery, color: safeColor }))
        .catch(err => console.error(err));
    });
  }

  function triggerButtonById(id) {
    transitionAfterClose(() => {
      document.getElementById(id)?.click();
    });
  }

  function executeAction(action) {
    if (!action) return;
    switch (action.type) {
      case 'play':
        triggerButtonById('play');
        break;
      case 'errors':
        triggerButtonById('errors');
        break;
      case 'puzzles':
        triggerButtonById('puzzles');
        break;
      case 'mentor':
        triggerMentor(action.query, action.color);
        break;
      case 'review':
        triggerReview(action.entry);
        break;
      case 'reset-filters':
        state.period = 'all';
        state.mode = 'all';
        render();
        break;
      default:
        break;
    }
  }

  function onKeyDown(e) {
    if (closed || !modal.open) return;
    const activeTabBtn = document.activeElement?.closest?.('[data-ins-tab]');
    if (activeTabBtn && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const order = ['overview', 'openings', 'phases'];
      const curIdx = order.indexOf(state.tab);
      if (curIdx !== -1) {
        e.preventDefault();
        const nextIdx = (curIdx + (e.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length;
        state.tab = order[nextIdx];
        render();
        document.querySelector(`#insightsPanel [data-ins-tab="${state.tab}"]`)?.focus();
      }
    }
  }

  function render() {
    if (closed) return;
    const dueErrorsCount = readDueErrorsCount();
    currentModel = buildInsightsModel({
      bots,
      historyList,
      rating: resolvedRating,
      period: state.period,
      mode: state.mode,
      dueErrorsCount
    });

    const isTrulyEmpty = currentModel.totalAllGames === 0;
    const isFilterEmpty = !isTrulyEmpty && currentModel.summary.total === 0;

    let bodyHtml = '';
    if (isTrulyEmpty) {
      bodyHtml = renderEmptyState();
    } else if (isFilterEmpty) {
      bodyHtml = renderFilteredEmptyState(currentModel);
    } else if (state.tab === 'openings') {
      bodyHtml = renderOpeningsTab(currentModel, state);
    } else if (state.tab === 'phases') {
      bodyHtml = renderPhasesTab(currentModel);
    } else {
      bodyHtml = renderOverviewTab(currentModel);
    }

    const subtitle = isTrulyEmpty
      ? 'Painel offline de evolução, aberturas e padrões de jogo'
      : `${plural(currentModel.summary.total, 'partida no recorte', 'partidas no recorte')} · ${plural(currentModel.summary.reviewedCount, 'revisada', 'revisadas')}`;

    content.innerHTML = `
      <div id="insightsPanel" class="ins-root" data-active-tab="${esc(state.tab)}">
        <div class="ins-topbar">
          <div class="ins-title-wrap">
            <span class="ins-eyebrow">Estatísticas pessoais · Offline</span>
            <h2>Seu desempenho no Roque</h2>
            <p class="ins-subtitle">${esc(subtitle)}</p>
          </div>
          <div class="ins-rating-pill" title="Rating pessoal atual">
            <span>Rating</span>
            <strong>${esc(resolvedRating)}</strong>
          </div>
        </div>

        ${!isTrulyEmpty ? `
          <div class="ins-controls-bar">
            <div class="ins-tabs" role="tablist" aria-label="Seções de estatísticas">
              <button type="button" role="tab" data-ins-tab="overview" aria-selected="${state.tab === 'overview'}">Visão geral</button>
              <button type="button" role="tab" data-ins-tab="openings" aria-selected="${state.tab === 'openings'}">Aberturas</button>
              <button type="button" role="tab" data-ins-tab="phases" aria-selected="${state.tab === 'phases'}">Fases e erros</button>
            </div>
            <div class="ins-filters">
              <div class="ins-seg-group" role="group" aria-label="Período">
                <button type="button" data-ins-period="7" aria-pressed="${state.period === '7'}">7 dias</button>
                <button type="button" data-ins-period="30" aria-pressed="${state.period === '30'}">30 dias</button>
                <button type="button" data-ins-period="all" aria-pressed="${state.period === 'all'}">Tudo</button>
              </div>
              <div class="ins-seg-group" role="group" aria-label="Tipo de partida">
                <button type="button" data-ins-mode="all" aria-pressed="${state.mode === 'all'}">Todas</button>
                <button type="button" data-ins-mode="rated" aria-pressed="${state.mode === 'rated'}">Pontuadas</button>
                <button type="button" data-ins-mode="training" aria-pressed="${state.mode === 'training'}">Treinos</button>
              </div>
            </div>
          </div>
        ` : ''}

        <div id="insightsBody" class="ins-body" role="tabpanel">
          ${bodyHtml}
        </div>
      </div>
    `;

    bindPanelEvents();
  }

  function bindPanelEvents() {
    const root = document.getElementById('insightsPanel');
    if (!root) return;

    const updatePointDetail = target => {
      const dot = target?.closest?.('[data-chart-idx]');
      const detailEl = document.getElementById('insightsChartDetail');
      if (!dot || !detailEl || !currentModel?.ratingSeries?.points) return;
      const idx = Number(dot.getAttribute('data-chart-idx'));
      const pt = currentModel.ratingSeries.points[idx];
      if (pt) detailEl.textContent = describeChartPoint(pt);
    };

    root.onclick = e => {
      const tabBtn = e.target.closest('[data-ins-tab]');
      if (tabBtn) {
        const nextTab = tabBtn.getAttribute('data-ins-tab');
        if (nextTab && nextTab !== state.tab) {
          state.tab = nextTab;
          render();
        }
        return;
      }

      const periodBtn = e.target.closest('[data-ins-period]');
      if (periodBtn) {
        const nextPeriod = periodBtn.getAttribute('data-ins-period');
        if (nextPeriod && nextPeriod !== state.period) {
          state.period = nextPeriod;
          render();
        }
        return;
      }

      const modeBtn = e.target.closest('[data-ins-mode]');
      if (modeBtn) {
        const nextMode = modeBtn.getAttribute('data-ins-mode');
        if (nextMode && nextMode !== state.mode) {
          state.mode = nextMode;
          render();
        }
        return;
      }

      const opColorBtn = e.target.closest('[data-op-color]');
      if (opColorBtn) {
        const nextColor = opColorBtn.getAttribute('data-op-color');
        if (nextColor && nextColor !== state.openingColor) {
          state.openingColor = nextColor;
          render();
        }
        return;
      }

      const emptyPlay = e.target.closest('[data-empty-play]');
      if (emptyPlay) {
        triggerButtonById('play');
        return;
      }

      const heroBtn = e.target.closest('[data-hero-action]');
      if (heroBtn && currentModel?.nextTraining) {
        const which = heroBtn.getAttribute('data-hero-action');
        const action = which === 'secondary'
          ? currentModel.nextTraining.secondaryAction
          : currentModel.nextTraining.primaryAction;
        executeAction(action);
        return;
      }

      const trainOpBtn = e.target.closest('[data-train-query]');
      if (trainOpBtn) {
        const query = trainOpBtn.getAttribute('data-train-query') || '';
        const color = trainOpBtn.getAttribute('data-train-color') || 'w';
        triggerMentor(query, color);
        return;
      }

      const reviewCandBtn = e.target.closest('[data-review-candidate]');
      if (reviewCandBtn && currentModel?.reviewCandidates) {
        const idx = Number(reviewCandBtn.getAttribute('data-review-candidate'));
        const cand = currentModel.reviewCandidates[idx];
        if (cand?.entry) triggerReview(cand.entry);
        return;
      }

      const chartDot = e.target.closest('[data-chart-idx]');
      if (chartDot) {
        updatePointDetail(chartDot);
      }
    };

    const sortSel = document.getElementById('insightsOpeningSort');
    if (sortSel) {
      sortSel.onchange = () => {
        state.openingSort = sortSel.value;
        render();
      };
    }

    root.addEventListener('mouseover', e => updatePointDetail(e.target));
    root.addEventListener('focusin', e => updatePointDetail(e.target));
  }

  activeCleanup = cleanup;
  window.addEventListener('keydown', onKeyDown);
  modal.addEventListener('close', cleanup, { once: true });

  render();

  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;

  return {
    refresh: render,
    close: () => modal.close()
  };
}
