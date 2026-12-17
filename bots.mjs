import { portrait } from './portraits.mjs';

export const BASE_BOTS = [
  ['Pingo', 400, 0, 3, 0.7],
  ['Luna', 800, 1, 5, 0.32],
  ['Bento', 1200, 4, 8, 0.12],
  ['Iara', 1600, 9, 10, 0],
  ['Atlas', 2100, 20, 13, 0]
];

export const STYLES = [
  'Equilibrado',
  'Procura xeques',
  'Gosta de capturar',
  'Disputa o centro',
  'Desenvolve as peças'
];

export const STOCKFISH_LABELS = [
  'Primeiros passos',
  'Casual',
  'Intermediário',
  'Avançado',
  'Especialista'
];

export const TIERS = [
  { id: 'all', label: 'Todos', min: 0, max: 9999 },
  { id: 'iniciante', label: 'Iniciante', min: 0, max: 700 },
  { id: 'casual', label: 'Casual', min: 701, max: 1100 },
  { id: 'intermediario', label: 'Intermediário', min: 1101, max: 1500 },
  { id: 'avancado', label: 'Avançado', min: 1501, max: 1850 },
  { id: 'especialista', label: 'Especialista', min: 1851, max: 9999 }
];

const STOCKFISH_NOTES = [
  'Mistura muitos lances livres com respostas simples do motor; ótimo para aprender sem pressão.',
  'Ritmo calmo com aberturas ocasionais; bom degrau para praticar capturas e atenção básica.',
  'Já pune peças deixadas sem defesa e testa sua concentração no meio-jogo.',
  'Calcula sequências limpas com o Stockfish e aproveita imprecisões táticas.',
  'Perfil mais exigente do Stockfish, buscando respostas fortes em maior profundidade.'
];

const STYLE_NOTES = [
  'Joga de forma equilibrada, sem puxar demais para um único tipo de lance.',
  'Dá preferência a xeques e pressão direta sobre o rei quando há abertura.',
  'Busca trocas e capturas com frequência, gerando posições mais abertas.',
  'Valoriza casas centrais como d4, d5, e4 e e5 para ganhar espaço.',
  'Prioriza desenvolver cavalos, bispos e proteger o rei com o roque.'
];

const BASE_PERSONAS = [
  { archetype: 'Acolhedor', voice: 'pingo', motto: 'Cada lance é uma descoberta — sem pressa!' },
  { archetype: 'Serena', voice: 'luna', motto: 'Calma no tabuleiro ajuda a enxergar o melhor plano.' },
  { archetype: 'Atento', voice: 'bento', motto: 'Peça solta quase sempre vira tema tático.' },
  { archetype: 'Calculista', voice: 'iara', motto: 'Um lance preciso muda o rumo de toda a partida.' },
  { archetype: 'Mestre', voice: 'atlas', motto: 'Domine o centro, proteja o rei e calcule até o fim.' }
];

const STYLE_PERSONAS = [
  { archetype: 'Versátil', voice: 'balanced', mottos: ['Equilíbrio entre ataque e defesa.', 'Adapto meu plano a cada lance seu.', 'Sem exageros: jogo o que a posição pede.'] },
  { archetype: 'Ofensivo', voice: 'checks', mottos: ['Se o rei abrir brecha, o xeque aparece.', 'Gosto de colocar pressão desde cedo.', 'Iniciativa primeiro, descanso depois.'] },
  { archetype: 'Tático', voice: 'captures', mottos: ['Trocas bem calculadas simplificam tudo.', 'Fico de olho em qualquer peça sem defesa.', 'Posição aberta é convite para calcular.'] },
  { archetype: 'Posicional', voice: 'center', mottos: ['Quem controla o centro respira melhor.', 'Espaço e estrutura constroem vitórias.', 'Cada casa central faz diferença.'] },
  { archetype: 'Clássico', voice: 'develop', mottos: ['Desenvolver peças e rocar cedo nunca sai de moda.', 'Primeiro todas as peças em jogo, depois o ataque.', 'Boa abertura prepara um meio-jogo tranquilo.'] }
];

const VOICE_LINES = {
  pingo: {
    start: ['Oi! Vamos jogar sem pressa e curtir cada lance.', 'Boa partida! Comece pelos peões do centro se quiser.'],
    opening: ['Opa, {opening}! Esse começo tem nome bonito.', 'Entramos em {opening}. Vamos ver onde dá!'],
    castle: ['Boa! O roque deixou seu rei bem mais seguro.', 'Gostei do roque! Agora sua torre pode entrar no jogo.'],
    playerCapture: ['Eita, essa peça eu não vi chegando!', 'Boa captura! Vou precisar prestar mais atenção.'],
    botCapture: ['Achei uma captura por aqui. Fique de olho nas peças soltas!', 'Peguei essa! Veja se consegue contra-atacar.'],
    playerCheck: ['Uau, xeque! Deixa eu tirar meu rei do perigo.', 'Xeque bem achado! Preciso me defender agora.'],
    botCheck: ['Xeque! Dá para sair, bloquear ou capturar a peça atacante.', 'Olha o xeque — veja com calma qual defesa é mais segura.'],
    win: ['Parabéns pela vitória! Você jogou muito bem.', 'Mandou bem demais! Já pode testar um desafio maior.'],
    loss: ['Foi uma boa partida! Dá uma olhada na revisão para aprender ainda mais.', 'Quase! Na revisão dá para ver qual lance mudou o jogo.'],
    draw: ['Empate! Partida equilibrada do começo ao fim.']
  },
  luna: {
    start: ['Boa partida! Vamos construir uma posição bem pensada.', 'Pronta para jogar. Observe o centro e desenvolva suas peças.'],
    opening: ['Interessante: {opening}. Vamos explorar essa ideia.', 'Gosto de jogar contra {opening}.'],
    castle: ['Ótimo roque. Rei protegido libera o resto do exército.', 'Excelente escolha — segurança do rei em primeiro lugar.'],
    playerCapture: ['Boa leitura! Você aproveitou bem essa captura.', 'Capturou no momento certo. Preciso reorganizar minha defesa.'],
    botCapture: ['Consegui ganhar essa peça. Confira sempre quem está defendendo quem.', 'Aproveitei a brecha — mas a partida ainda está aberta.'],
    playerCheck: ['Bom xeque! Isso me obriga a responder com cuidado.', 'Você achou um xeque incômodo para o meu rei.'],
    botCheck: ['Xeque! Respire fundo e confira todas as saídas do rei.', 'Um xeque para testar sua defesa.'],
    win: ['Bela vitória! Seu plano funcionou muito bem.', 'Você mereceu vencer. Excelente progresso!'],
    loss: ['Boa luta! Revise o maior erro para transformar essa partida em treino.', 'Partida instrutiva — cada revisão deixa seu olhar mais afiado.'],
    draw: ['Empate justo! Os dois lados defenderam bem.']
  },
  bento: {
    start: ['Vamos jogar! Vou ficar atento a qualquer peça sem defesa.', 'Boa partida. Atenção redobrada com táticas no meio-jogo.'],
    opening: ['{opening} no tabuleiro. Agora começa a disputa por iniciativa.', 'Boa escolha com {opening}.'],
    castle: ['Roque sólido. Agora podemos disputar o meio-jogo de verdade.', 'Rei seguro — isso evita várias surpresas táticas.'],
    playerCapture: ['Acertou em cheio! Boa visão tática.', 'Essa captura me pegou. Excelente atenção!'],
    botCapture: ['Vi uma peça vulnerável e aproveitei.', 'Captura importante — veja como contra-atacar no centro.'],
    playerCheck: ['Xeque afiado! Preciso escolher a melhor resposta.', 'Boa pressão sobre o meu rei.'],
    botCheck: ['Xeque! Confira se há bloqueio ou captura antes de mover o rei.', 'Hora de defender o rei com precisão.'],
    win: ['Excelente partida! Você neutralizou minhas ameaças.', 'Vitória limpa! Sua atenção tática fez diferença.'],
    loss: ['Bom duelo! Veja na revisão onde surgiu a virada.', 'Uma tática decidiu — vale refazer aquele lance na revisão.'],
    draw: ['Empate bem disputado! Nenhum lado cedeu.']
  },
  iara: {
    start: ['Boa partida. Vou buscar precisão em cada sequência.', 'Vamos testar seu cálculo hoje. Bom jogo!'],
    opening: ['{opening} — uma linha rica em detalhes estratégicos.', 'Entramos em {opening}. Cada tempo conta agora.'],
    castle: ['Roque bem sincronizado. Boa coordenação das peças.', 'Segurança garantida; agora é hora de planejar o ataque.'],
    playerCapture: ['Lance preciso! Você viu a combinação antes de mim.', 'Boa captura. A posição ficou bem interessante.'],
    botCapture: ['Encontrei um recurso tático aqui.', 'Ganhei material nessa sequência — busque atividade para compensar.'],
    playerCheck: ['Xeque forte! Você está jogando com iniciativa.', 'Boa sequência de ataque.'],
    botCheck: ['Xeque. Avalie bem a melhor casa ou bloqueio.', 'Pressão direta sobre o rei.'],
    win: ['Impressionante! Você calculou muito bem esta partida.', 'Vitória de alto nível. Parabéns!'],
    loss: ['Partida exigente! A revisão vai mostrar os momentos críticos.', 'Bom treino contra cálculo direto — tente refazer o lance-chave.'],
    draw: ['Empate muito sólido! Excelente precisão.']
  },
  atlas: {
    start: ['Mostre seu melhor plano. Boa partida!', 'Cada detalhe importa daqui em diante. Vamos jogar.'],
    opening: ['{opening}. Vamos ver quem entende melhor os planos desta estrutura.', 'Clássico: {opening}.'],
    castle: ['Rei protegido. Agora a luta estratégica começa de verdade.', 'Boa profilaxia com o roque.'],
    playerCapture: ['Excelente cálculo! Você encontrou um recurso forte.', 'Captura precisa — respeito esse lance.'],
    botCapture: ['Aproveitei uma imprecisão para ganhar material.', 'Nessa linha, cada peça solta tem preço alto.'],
    playerCheck: ['Xeque muito bem preparado.', 'Boa iniciativa — preciso responder com exatidão.'],
    botCheck: ['Xeque. Mantenha a calma e calcule a defesa.', 'O rei entrou na mira — atenção total.'],
    win: ['Notável! Vencer aqui exige muita precisão.', 'Grande partida! Você manteve o controle até o fim.'],
    loss: ['Ótimo desafio! Estudar esta revisão traz lições valiosas.', 'Partida intensa — use a revisão para explorar as alternativas.'],
    draw: ['Empate contra força máxima! Resultado admirável.']
  },
  balanced: {
    start: ['Boa partida! Vamos ver que tipo de posição surge hoje.', 'Tudo pronto — jogue no seu ritmo.'],
    opening: ['Chegamos em {opening}. Boa base para o meio-jogo!', 'Olha só: {opening}.'],
    castle: ['Bom roque! Rei protegido facilita os próximos planos.', 'Segurança do rei em dia.'],
    playerCapture: ['Boa captura! Você aproveitou a chance.', 'Bem jogado — essa troca mudou o equilíbrio.'],
    botCapture: ['Vi uma boa captura e aproveitei.', 'Troca interessante para o meu lado.'],
    playerCheck: ['Bom xeque! Hora de defender o rei.', 'Você criou uma ameaça direta.'],
    botCheck: ['Xeque! Veja qual defesa mantém suas peças coordenadas.', 'Atenção ao rei!'],
    win: ['Parabéns! Você conduziu a partida muito bem.', 'Vitória merecida!'],
    loss: ['Boa partida! Vale conferir os momentos-chave na revisão.', 'Duelo equilibrado — na próxima você vira!'],
    draw: ['Empate bem jogado pelos dois lados.']
  },
  checks: {
    start: ['Fique de olho no rei — eu adoro um bom ataque!', 'Boa partida! Prometo não deixar o jogo parado.'],
    opening: ['{opening}! Ótima abertura para buscar iniciativa.', 'Com {opening}, o ataque pode começar rápido.'],
    castle: ['Sábio fazer o roque antes que eu chegue perto!', 'Boa defesa — tirou o rei da linha de fogo.'],
    playerCapture: ['Boa resposta! Você segurou minha pressão.', 'Opa, bela captura no contra-ataque!'],
    botCapture: ['Aproveitei a abertura para capturar!', 'Mais um passo no ataque.'],
    playerCheck: ['Aí sim! Agora quem leva o xeque sou eu.', 'Contra-ataque com xeque — gostei de ver!'],
    botCheck: ['Xeque! É assim que eu gosto de jogar.', 'Pressão direta no rei — como você responde?'],
    win: ['Você segurou o ataque e venceu com mérito!', 'Bela defesa e ótimo contra-ataque!'],
    loss: ['Partida eletrizante! Veja na revisão como travar o ataque antes.', 'O ataque encaixou — na revisão dá para achar a defesa exata.'],
    draw: ['Muita ação e empate justo no final!']
  },
  captures: {
    start: ['Gosto de posições abertas e boas trocas. Vamos jogar!', 'Boa partida! Proteja bem cada peça.'],
    opening: ['{opening}: ótimo terreno para táticas e trocas.', 'Interessante entrar em {opening}.'],
    castle: ['Boa! Agora suas torres se conectam melhor.', 'Roque seguro — menos peças vulneráveis.'],
    playerCapture: ['Boa troca! Você enxergou o detalhe tático.', 'Capturou bem! Agora preciso recalcular.'],
    botCapture: ['Não resisti a essa captura.', 'Troca favorável por aqui — fique atento às peças soltas.'],
    playerCheck: ['Xeque certeiro! Bela combinação.', 'Essa você calculou bem.'],
    botCheck: ['Xeque para abrir linhas!', 'Atenção ao rei enquanto as linhas se abrem.'],
    win: ['Você ganhou as batalhas táticas hoje. Parabéns!', 'Ótima visão nas trocas!'],
    loss: ['Partida movimentada! A revisão mostra qual troca fez diferença.', 'Uma captura decidiu o rumo — vale rever o lance.'],
    draw: ['Trocas equilibradas até o empate!']
  },
  center: {
    start: ['Vamos disputar o centro casa por casa. Boa partida!', 'Pronto! Quem controla o centro dita o ritmo.'],
    opening: ['{opening} — ótima briga pelas casas centrais.', 'Gosto dessa disputa em {opening}.'],
    castle: ['Bom roque! Agora dá para apoiar o centro com a torre.', 'Rei seguro e estrutura firme.'],
    playerCapture: ['Boa ruptura! Você abriu o centro no momento certo.', 'Captura estratégica bem jogada.'],
    botCapture: ['Ganhei espaço nessa captura central.', 'Esse lance ajuda a firmar minhas casas centrais.'],
    playerCheck: ['Bom xeque! Abriu uma brecha na minha estrutura.', 'Xeque incômodo — vou reorganizar minhas peças.'],
    botCheck: ['Xeque aproveitando as linhas centrais!', 'Cuidado com as diagonais e colunas abertas.'],
    win: ['Excelente domínio do tabuleiro! Vitória merecida.', 'Você controlou o centro melhor do que eu.'],
    loss: ['Boa partida estratégica! A revisão mostra onde o centro virou.', 'Vale rever a transição para o meio-jogo.'],
    draw: ['Batalha posicional equilibrada — ótimo empate!']
  },
  develop: {
    start: ['Peças em jogo e rei seguro: assim nasce uma boa partida!', 'Boa partida! Vamos desenvolver tudo com harmonia.'],
    opening: ['{opening}: desenvolvimento limpo e clássico.', 'Ótima escolha com {opening}.'],
    castle: ['Excelente roque! Livro-texto de boa abertura.', 'Adoro ver um roque bem feito!'],
    playerCapture: ['Boa jogada! Suas peças estavam bem coordenadas.', 'Aproveitou o desenvolvimento para capturar.'],
    botCapture: ['Minhas peças ativas encontraram essa captura.', 'Desenvolvimento ativo sempre gera chances.'],
    playerCheck: ['Ótimo xeque com peças bem colocadas!', 'Bela coordenação no ataque.'],
    botCheck: ['Xeque com apoio das peças desenvolvidas!', 'Veja como manter suas peças protegidas ao defender.'],
    win: ['Você desenvolveu com precisão e converteu muito bem!', 'Partida harmoniosa — parabéns pela vitória!'],
    loss: ['Boa partida! Veja na revisão se alguma peça ficou parada demais.', 'Um passo de cada vez — a revisão vai ajudar bastante.'],
    draw: ['Desenvolvimento sólido dos dois lados — empate bonito!']
  }
};

export function tierForElo(elo) {
  return TIERS.find(t => t.id !== 'all' && elo >= t.min && elo <= t.max) || TIERS[1];
}

export function getBotMeta(index, bots) {
  const profile = bots[index] || bots[0];
  const [name, elo, , , randomChance = 0, styleIndex, temperature] = profile;
  const isMaia = profile.length > 5;
  const tier = tierForElo(elo);
  const style = isMaia ? STYLES[styleIndex] : STOCKFISH_LABELS[index] || tier.label;

  let pace = '';
  let personality = '';
  if (!isMaia) {
    pace = randomChance >= 0.5 ? 'Lances muito livres' : randomChance > 0 ? 'Oscilações ocasionais' : 'Cálculo direto';
    personality = STOCKFISH_NOTES[index] || 'Joga com o motor Stockfish na faixa indicada.';
  } else {
    const nuance = randomChance >= 0.25
      ? 'Escolhas bem livres e imprevisíveis.'
      : randomChance > 0
        ? 'Ainda varia bastante e oferece chances táticas.'
        : temperature >= 1.15
          ? 'Padrão humano variado e criativo.'
          : temperature <= 0.92
            ? 'Padrão humano mais firme e consistente.'
            : 'Padrão humano equilibrado para a faixa.';
    pace = randomChance > 0 ? 'Mais variado' : temperature >= 1.15 ? 'Criativo' : temperature <= 0.92 ? 'Consistente' : 'Ritmo estável';
    personality = `${STYLE_NOTES[styleIndex]} ${nuance}`;
  }

  let archetype = '';
  let voice = 'balanced';
  let motto = '';
  if (!isMaia) {
    const bp = BASE_PERSONAS[index] || BASE_PERSONAS[0];
    archetype = bp.archetype;
    voice = bp.voice;
    motto = bp.motto;
  } else {
    const sp = STYLE_PERSONAS[styleIndex] || STYLE_PERSONAS[0];
    archetype = sp.archetype;
    voice = sp.voice;
    motto = sp.mottos[index % sp.mottos.length];
  }

  return {
    index,
    name,
    elo,
    engine: isMaia ? 'Maia-3' : 'Stockfish',
    engineKey: isMaia ? 'maia' : 'stockfish',
    tier: tier.id,
    tierLabel: tier.label,
    style,
    styleIndex: isMaia ? styleIndex : -1,
    pace,
    archetype,
    voice,
    motto,
    summary: isMaia ? `Maia-3 · ${style}` : `Stockfish · ${style}`,
    personality,
    traits: [isMaia ? 'Maia-3' : 'Stockfish', style, archetype]
  };
}

export function botContextualLine(index, bots, event, detail = {}) {
  const meta = getBotMeta(index, bots);
  const bank = VOICE_LINES[meta.voice] || VOICE_LINES.balanced;
  const list = bank[event] || VOICE_LINES.balanced[event];
  if (!list || !list.length) return '';
  const seed = (index * 17 + (detail.ply || 0) * 7 + (detail.salt || 0)) >>> 0;
  let text = list[seed % list.length];
  if (detail.opening) {
    const shortOpening = String(detail.opening).split(':')[0].slice(0, 34);
    text = text.replace('{opening}', shortOpening);
  }
  return text;
}

export function botAvatarSvg(index, bots) {
  const max = Array.isArray(bots) && bots.length ? bots.length - 1 : 52;
  const n = Number(index);
  const idx = Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
  return portrait(idx);
}

export function playerAvatarSvg() {
  return `<svg class="bot-avatar-svg" viewBox="0 0 64 64" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="#243129" stroke="#b7db7c" stroke-width="2.2"/>
    <circle cx="32" cy="32" r="22" fill="#b7db7c" opacity="0.1"/>
    <path d="M20 49c0-2.2 1.8-4 4-4h16c2.2 0 4 1.8 4 4v2H20z" fill="#b7db7c"/>
    <path d="M40.5 44c1.6-4.2 3.3-9 3.3-15.2 0-7.7-5.8-13.3-13.6-13.3h-4.6l2.4 5.2-5 9.2c-.8 1.5-.2 3.3 1.3 4.1l5.2 2.4-2.5 7.6z" fill="#eef4df"/>
    <circle cx="30" cy="24.5" r="1.8" fill="#1d281f"/>
  </svg>`;
}

export function recommendBots(rating, bots) {
  const metas = bots.map((_, i) => getBotMeta(i, bots));
  const pickClosest = (target, exclude = new Set()) => {
    let best = null;
    let bestScore = Infinity;
    for (const m of metas) {
      if (exclude.has(m.index)) continue;
      const diff = Math.abs(m.elo - target);
      const maiaBonus = m.engineKey === 'maia' ? -8 : 0;
      const score = diff + maiaBonus;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  };

  const used = new Set();
  const match = pickClosest(rating, used);
  if (match) used.add(match.index);
  const challenge = pickClosest(Math.min(2180, rating + 140), used);
  if (challenge) used.add(challenge.index);
  const comfort = pickClosest(Math.max(300, rating - 160), used);

  return [
    comfort && { tag: 'Treino tranquilo', reason: 'Bom para testar aberturas e ganhar confiança', bot: comfort },
    match && { tag: 'Na sua faixa', reason: 'Equilibrado para o seu rating atual', bot: match },
    challenge && { tag: 'Desafio leve', reason: 'Um degrau acima para evoluir no cálculo', bot: challenge }
  ].filter(Boolean);
}

const normalize = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const DISPLAY_TIERS = TIERS.filter(t => t.id !== 'all');

export function openBotGallery({ bots, currentBot, rating, currentSide = 'w', currentTime = '0', onPlay }) {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  const metas = bots.map((_, i) => getBotMeta(i, bots));
  const recs = recommendBots(rating, bots);
  const recByIndex = new Map(recs.map(r => [r.bot.index, r]));

  let selected = Number.isInteger(currentBot) && bots[currentBot] ? currentBot : 1;
  let selectedSide = currentSide === 'b' ? 'b' : 'w';
  const validTimes = new Set(['0', '60', '180', '300', '600', '900']);
  let selectedTime = validTimes.has(String(currentTime)) ? String(currentTime) : '0';
  let activeTier = 'all';
  let activeEngine = 'all';
  let query = '';

  content.innerHTML = `
    <div id="botGallery" class="bot-gallery">
      <div id="botSpotlight" class="gallery-spotlight" role="region" aria-label="Adversário selecionado"></div>

      <div class="gallery-main">
        <div class="gallery-topbar">
          <div class="gallery-title-wrap">
            <span class="gallery-eyebrow">53 adversários offline</span>
            <h2>Escolher adversário</h2>
          </div>
          <div class="rating-pill" title="Seu rating atual no Roque">
            <span>Seu rating</span>
            <strong>${rating}</strong>
          </div>
        </div>

        <div class="rec-strip" role="region" aria-label="Recomendações para o seu nível">
          <span class="rec-strip-label">Para o seu nível</span>
          <div id="botRecs" class="rec-grid"></div>
        </div>

        <div class="gallery-controls">
          <div class="gallery-filters">
            <input id="botSearch" type="search" placeholder="Buscar nome, estilo ou rating…" aria-label="Buscar adversário">
            <div id="botEngines" class="chip-row engine-row" role="group" aria-label="Filtrar por motor"></div>
          </div>
          <div class="gallery-subfilters">
            <div id="botTiers" class="chip-row tier-row" role="group" aria-label="Filtrar por nível"></div>
            <span id="botCount" class="gallery-count" role="status"></span>
          </div>
        </div>

        <div id="botGrid" class="bot-grid" role="region" aria-label="Adversários agrupados por dificuldade"></div>
      </div>
    </div>
  `;

  const spotlightEl = document.getElementById('botSpotlight');
  const recBox = document.getElementById('botRecs');
  const searchEl = document.getElementById('botSearch');
  const tiersEl = document.getElementById('botTiers');
  const enginesEl = document.getElementById('botEngines');
  const countEl = document.getElementById('botCount');
  const gridEl = document.getElementById('botGrid');

  function playSelected(idx = selected) {
    selected = idx;
    modal.close();
    if (onPlay) onPlay(selected, { side: selectedSide, time: selectedTime });
  }

  function syncSelectionUI(scrollIntoView = false) {
    for (const btn of recBox.querySelectorAll('.rec-card')) {
      const isSelected = Number(btn.dataset.botIndex) === selected;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    }
    let activeCard = null;
    for (const card of gridEl.querySelectorAll('.bot-card')) {
      const isSelected = Number(card.dataset.botIndex) === selected;
      card.classList.toggle('active', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
      if (isSelected) activeCard = card;
    }
    if (scrollIntoView && activeCard) {
      activeCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function selectBot(idx, scrollIntoView = false) {
    selected = idx;
    renderSpotlight();
    syncSelectionUI(scrollIntoView);
  }

  function renderSpotlight() {
    const m = metas[selected] || metas[0];
    const rec = recByIndex.get(m.index);
    spotlightEl.innerHTML = `
      <div class="spotlight-body">
        <div class="spotlight-top">
          <span class="spotlight-tier">${m.tierLabel}</span>
          <span class="spotlight-engine engine-${m.engineKey}">${m.engine}</span>
        </div>

        <div class="spotlight-hero">
          <div class="spotlight-portrait">${botAvatarSvg(m.index, bots)}</div>
          ${rec ? `<span class="spotlight-rec-pill">${rec.tag}</span>` : ''}
        </div>

        <div class="spotlight-copy">
          <div class="spotlight-identity">
            <h3 class="spotlight-name">${m.name}</h3>
            <span class="spotlight-elo">${m.elo}</span>
          </div>

          <div class="spotlight-meta">${m.archetype} · ${m.style}</div>

          <div class="spotlight-motto">“${m.motto}”</div>

          <p class="spotlight-desc">${m.personality}</p>
        </div>
      </div>

      <div id="botSelectedBar" class="spotlight-actions">
        <div class="spotlight-setup" role="group" aria-label="Configurações da partida">
          <label class="spotlight-field">
            <span>Sua cor</span>
            <select id="gallerySide" aria-label="Sua cor na partida">
              <option value="w">Brancas</option>
              <option value="b">Pretas</option>
            </select>
          </label>
          <label class="spotlight-field">
            <span>Tempo</span>
            <select id="galleryTime" aria-label="Tempo por jogador">
              <option value="0">Sem relógio</option>
              <option value="60">1 min</option>
              <option value="180">3 min</option>
              <option value="300">5 min</option>
              <option value="600">10 min</option>
              <option value="900">15 min</option>
            </select>
          </label>
        </div>
        <button type="button" id="botStartMatch" class="spotlight-play primary">Jogar com ${m.name}</button>
      </div>
    `;

    const sideEl = document.getElementById('gallerySide');
    const timeEl = document.getElementById('galleryTime');
    sideEl.value = selectedSide;
    timeEl.value = selectedTime;
    sideEl.onchange = () => { selectedSide = sideEl.value === 'b' ? 'b' : 'w'; };
    timeEl.onchange = () => { selectedTime = timeEl.value; };
    document.getElementById('botStartMatch').onclick = () => playSelected(selected);
  }

  function renderRecs() {
    recBox.replaceChildren();
    for (const rec of recs) {
      const m = rec.bot;
      const isSelected = selected === m.index;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rec-card' + (isSelected ? ' active' : '');
      btn.dataset.botIndex = String(m.index);
      btn.title = `${rec.tag}: ${rec.reason}`;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.innerHTML = `
        <span class="rec-tag">${rec.tag}</span>
        <span class="rec-id"><strong>${m.name}</strong><em>${m.elo}</em></span>
      `;
      btn.onclick = () => selectBot(m.index, true);
      btn.ondblclick = () => playSelected(m.index);
      recBox.append(btn);
    }
  }

  function renderFilters() {
    enginesEl.replaceChildren();
    for (const [key, label] of [['all', 'Todos'], ['maia', 'Maia-3'], ['stockfish', 'Stockfish']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (activeEngine === key ? ' active' : '');
      b.dataset.engine = key;
      b.setAttribute('aria-pressed', String(activeEngine === key));
      b.textContent = label;
      b.onclick = () => { activeEngine = key; renderFilters(); renderGrid(); };
      enginesEl.append(b);
    }

    tiersEl.replaceChildren();
    for (const tier of TIERS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (activeTier === tier.id ? ' active' : '');
      b.dataset.tier = tier.id;
      b.setAttribute('aria-pressed', String(activeTier === tier.id));
      b.textContent = tier.label;
      b.onclick = () => { activeTier = tier.id; renderFilters(); renderGrid(); };
      tiersEl.append(b);
    }
  }

  function renderGrid() {
    const q = normalize(query);
    const filtered = metas.filter(m => {
      if (activeTier !== 'all' && m.tier !== activeTier) return false;
      if (activeEngine !== 'all' && m.engineKey !== activeEngine) return false;
      if (!q) return true;
      const hay = normalize(`${m.name} ${m.elo} ${m.engine} ${m.style} ${m.tierLabel} ${m.archetype} ${m.personality}`);
      return hay.includes(q);
    });

    countEl.textContent = filtered.length === metas.length
      ? `${metas.length} bots`
      : `${filtered.length} de ${metas.length}`;
    gridEl.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.innerHTML = '<p>Nenhum adversário encontrado com esses filtros.</p>';
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'gallery-reset-btn';
      resetBtn.textContent = 'Mostrar todos';
      resetBtn.onclick = () => {
        query = '';
        searchEl.value = '';
        activeTier = 'all';
        activeEngine = 'all';
        renderFilters();
        renderGrid();
      };
      empty.append(resetBtn);
      gridEl.append(empty);
      return;
    }

    for (const tier of DISPLAY_TIERS) {
      const groupBots = filtered
        .filter(m => m.tier === tier.id)
        .sort((a, b) => a.elo - b.elo || a.index - b.index);
      if (!groupBots.length) continue;

      const minElo = groupBots[0].elo;
      const maxElo = groupBots[groupBots.length - 1].elo;
      const rangeText = minElo === maxElo ? String(minElo) : `${minElo}–${maxElo}`;

      const section = document.createElement('section');
      section.className = 'bot-tier-group';
      section.dataset.tierGroup = tier.id;

      const head = document.createElement('div');
      head.className = 'bot-tier-head';
      head.innerHTML = `
        <span class="bot-tier-title">${tier.label}</span>
        <span class="bot-tier-meta">
          <span class="bot-tier-range">${rangeText}</span>
          <span class="bot-tier-count">${groupBots.length}</span>
        </span>
      `;

      const row = document.createElement('div');
      row.className = 'bot-tier-row';
      row.setAttribute('role', 'list');

      for (const m of groupBots) {
        const isSelected = selected === m.index;
        const isRec = recByIndex.has(m.index);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'bot-card' + (isSelected ? ' active' : '') + (isRec ? ' is-rec' : '');
        card.dataset.botIndex = String(m.index);
        card.setAttribute('role', 'listitem');
        card.setAttribute('aria-pressed', String(isSelected));
        card.setAttribute('aria-label', `${m.name}, rating ${m.elo}, ${m.tierLabel}, ${m.style}`);
        card.innerHTML = `
          <span class="bot-face-frame">
            ${botAvatarSvg(m.index, bots)}
            ${isRec ? '<span class="bot-rec-dot" title="Recomendado para o seu nível" aria-hidden="true">★</span>' : ''}
          </span>
          <span class="bot-face-name">${m.name}</span>
          <span class="bot-face-elo">${m.elo}</span>
        `;
        card.onclick = () => selectBot(m.index, false);
        card.ondblclick = () => playSelected(m.index);
        row.append(card);
      }

      section.append(head, row);
      gridEl.append(section);
    }
  }

  searchEl.oninput = () => {
    query = searchEl.value;
    renderGrid();
  };

  renderFilters();
  renderRecs();
  renderGrid();
  renderSpotlight();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;

  const initialCard = gridEl.querySelector(`.bot-card[data-bot-index="${selected}"]`);
  if (initialCard) initialCard.scrollIntoView({ block: 'nearest' });
}
