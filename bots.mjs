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

const PALETTES = [
  { bg: '#213733', accent: '#7cd2ae', cloth: '#346356', trim: '#b7db7c', extra: '#162724' },
  { bg: '#372e22', accent: '#e7c26e', cloth: '#685032', trim: '#f4dc95', extra: '#251e16' },
  { bg: '#223145', accent: '#7eb9ec', cloth: '#355072', trim: '#a6d6fa', extra: '#162130' },
  { bg: '#3f282a', accent: '#e7927e', cloth: '#734042', trim: '#f6b9a8', extra: '#2a1a1c' },
  { bg: '#26362d', accent: '#9fd07c', cloth: '#405d43', trim: '#cbe8a6', extra: '#19241e' },
  { bg: '#312942', accent: '#be9fed', cloth: '#544372', trim: '#dac9fa', extra: '#201a2d' },
  { bg: '#1e363e', accent: '#6fd0dd', cloth: '#2f5d6b', trim: '#a5e8f2', extra: '#13242a' },
  { bg: '#3d3025', accent: '#dfa86e', cloth: '#6a4e36', trim: '#f2ca9b', extra: '#281f17' },
  { bg: '#2f3526', accent: '#c4cf74', cloth: '#525c39', trim: '#e1ea9e', extra: '#1f2419' },
  { bg: '#3b2938', accent: '#e098c0', cloth: '#68425f', trim: '#f2c1dc', extra: '#261a24' },
  { bg: '#21333b', accent: '#77c2d6', cloth: '#345563', trim: '#aadced', extra: '#162228' },
  { bg: '#362d2a', accent: '#d89b82', cloth: '#5d4943', trim: '#ecc1ae', extra: '#231c1a' }
];

const SKIN_TONES = ['#f5dfc8', '#ecc8a7', '#dfb28a', '#c99268', '#a6704c', '#82543a'];
const HAIR_COLORS = ['#1b2126', '#3a271f', '#593e2e', '#26303d', '#734c31', '#483148', '#2a3a32', '#8f5938', '#b7894c', '#c8ced4'];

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

function tierCrownSvg(tierId, color) {
  if (tierId === 'iniciante') {
    return `<circle cx="32" cy="11" r="4.2" fill="${color}"/><rect x="27" y="14.5" width="10" height="2.4" rx="1.2" fill="${color}"/>`;
  }
  if (tierId === 'casual') {
    return `<path d="M25 17c1-5 5-8 10-8 2.5 0 4 1.6 4 3.5-2.2.3-3.6 1.5-3.6 3.5v1z" fill="${color}"/>`;
  }
  if (tierId === 'intermediario') {
    return `<path d="M32 7.5c3.2 2.4 5.2 5.4 5.2 8.5H26.8c0-3.1 2-6.1 5.2-8.5z" fill="${color}"/><circle cx="32" cy="6.8" r="1.8" fill="${color}"/>`;
  }
  if (tierId === 'avancado') {
    return `<path d="M24 16.5V10h3.5v2.4h2.8V10h3.4v2.4h2.8V10H40v6.5z" fill="${color}"/>`;
  }
  return `<path d="M23 16.5 25 9.5l5 3.6L32 7.5l2 5.6 5-3.6 2 7z" fill="${color}"/><circle cx="32" cy="6.8" r="1.6" fill="${color}"/>`;
}

function bgPatternSvg(styleIndex, accent) {
  const s = styleIndex < 0 ? 5 : styleIndex;
  if (s === 0) return `<circle cx="52" cy="14" r="13" fill="${accent}" opacity="0.14"/><circle cx="12" cy="52" r="10" fill="${accent}" opacity="0.1"/>`;
  if (s === 1) return `<path d="M46 6 58 18M40 6 58 24M52 6 58 12" stroke="${accent}" stroke-width="2" opacity="0.22" stroke-linecap="round"/>`;
  if (s === 2) return `<polygon points="52,8 58,14 52,20 46,14" fill="${accent}" opacity="0.18"/><polygon points="12,12 16,16 12,20 8,16" fill="${accent}" opacity="0.14"/>`;
  if (s === 3) return `<rect x="44" y="8" width="12" height="12" rx="2" fill="none" stroke="${accent}" stroke-width="1.8" opacity="0.22"/><rect x="8" y="44" width="10" height="10" rx="2" fill="${accent}" opacity="0.12"/>`;
  if (s === 4) return `<path d="M8 18Q18 8 28 18M38 14Q48 4 58 14" fill="none" stroke="${accent}" stroke-width="2" opacity="0.2" stroke-linecap="round"/>`;
  return `<circle cx="32" cy="32" r="25" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 4" opacity="0.22"/>`;
}

export function botAvatarSvg(index, bots) {
  const meta = getBotMeta(index, bots);
  const hash = ((index + 1) * 2654435761 ^ (meta.name.charCodeAt(0) * 97 + (meta.name.charCodeAt(1) || 11) * 31 + meta.elo * 7)) >>> 0;
  const pal = PALETTES[index < 5 ? index : (index * 5 + (hash % 7)) % PALETTES.length];
  const skin = SKIN_TONES[index < 5 ? [0, 1, 2, 3, 1][index] : (hash >> 4) % SKIN_TONES.length];
  const hair = HAIR_COLORS[index < 5 ? [4, 0, 1, 5, 9][index] : (hash >> 8) % HAIR_COLORS.length];
  const ring = meta.engineKey === 'stockfish' ? '#e8c67c' : '#85d6b5';

  // Distinctive silhouettes & props across the 53 characters
  const hairType = index < 5 ? [3, 4, 0, 5, 6][index] : (index + (hash >> 12)) % 8;
  const mouthType = index < 5 ? [0, 2, 1, 3, 3][index] : (hash >> 15) % 5;
  const browType = index < 5 ? [0, 1, 2, 2, 3][index] : (hash >> 18) % 4;
  const outfitType = index < 5 ? [1, 0, 2, 3, 2][index] : (hash >> 20) % 4;
  const glassType = index === 2 ? 1 : (index < 5 ? 0 : (hash % 7 === 1 ? 1 : hash % 7 === 4 ? 2 : 0));
  const hasBeard = index === 4 || (index >= 5 && (hash >> 22) % 7 === 0);
  const hasFreckles = index === 0 || (index >= 5 && (hash >> 24) % 5 === 0);
  const hasBlush = index === 0 || index === 1 || (index >= 5 && (hash >> 25) % 4 === 1);
  const hasEarring = index === 3 || (index >= 5 && (hash >> 26) % 5 === 2);
  const hasCap = index === 0 || (index >= 5 && (hash >> 27) % 8 === 0);
  const hasHeadband = index === 3 || (index >= 5 && !hasCap && (hash >> 28) % 7 === 0);

  // Back hair for longer styles
  const backHairSvg = hairType === 4
    ? `<path d="M18 33c0-10 6-16 14-16s14 6 14 16v12c-3 2-6 3-14 3s-11-1-14-3z" fill="${hair}"/>`
    : hairType === 5
      ? `<circle cx="32" cy="14" r="5.5" fill="${hair}"/><path d="M19 32c0-8.5 5.6-14 13-14s13 5.5 13 14v6c-3 2-7 3-13 3s-10-1-13-3z" fill="${hair}"/>`
      : hairType === 7
        ? `<circle cx="20" cy="34" r="6" fill="${hair}"/><circle cx="44" cy="34" r="6" fill="${hair}"/><circle cx="22" cy="24" r="5.5" fill="${hair}"/><circle cx="42" cy="24" r="5.5" fill="${hair}"/><circle cx="32" cy="20" r="6.5" fill="${hair}"/>`
        : '';

  const frontHairSvg = hasCap
    ? `<path d="M19 29c1-7.5 6-11.5 13-11.5S44 21.5 45 29z" fill="${pal.cloth}" stroke="${pal.trim}" stroke-width="1.4"/><path d="M17 29.2c5-2.2 25-2.2 31 .2-4 1.6-26 1.6-31-.2z" fill="${pal.accent}"/>`
    : hairType === 0
      ? `<path d="M20 31c0-8 5.2-13 12-13s12 5 12 13c-3-3.4-7-5-12-5s-9 1.6-12 5z" fill="${hair}"/>`
      : hairType === 1
        ? `<path d="M19.5 32.5c0-9 5.5-14.5 12.5-14.5s12.5 5.5 12.5 14.5c-2.6-4.2-6.5-6.6-12.5-6.6s-9.9 2.4-12.5 6.6z" fill="${hair}"/>`
        : hairType === 2
          ? `<path d="M20.5 30.5c0-7.5 4.8-12.5 11.5-12.5 6.6 0 11.5 5 11.5 12.5-3.4-2.2-8-4.8-14.5-4-3.4.4-6.2 1.8-8.5 4z" fill="${hair}"/>`
          : hairType === 3
            ? `<path d="M20 31c.6-8 5.5-13 12-13s11.4 5 12 13c-2.2-2.8-5.2-4.4-9-5l-3-3.2-3 3.2c-3.8.6-6.8 2.2-9 5z" fill="${hair}"/><path d="M28 19l4-4 3 4.2 3.5-2.2-.8 4.4z" fill="${hair}"/>`
            : hairType === 4
              ? `<path d="M20 31c1-7.2 5.4-12 12-12 6.8 0 11 4.8 12 12-3.5-3.2-7.5-5.2-14.5-4.4-3.8.5-7 2-9.5 4.4z" fill="${hair}"/>`
              : hairType === 5
                ? `<path d="M20.5 30.5c1-7 5.2-11.5 11.5-11.5s10.5 4.5 11.5 11.5c-3.2-3-7-4.4-11.5-4.4s-8.3 1.4-11.5 4.4z" fill="${hair}"/>`
                : hairType === 6
                  ? `<path d="M20.5 29.5c.8-6.8 5.4-11 11.5-11s10.7 4.2 11.5 11c-2.8-2.4-6.8-3.8-11.5-3.8s-8.7 1.4-11.5 3.8z" fill="${hair}"/>`
                  : `<path d="M20 31c1-6.5 5.4-10.5 12-10.5s11 4 12 10.5c-3.2-2.6-7.2-3.8-12-3.8s-8.8 1.2-12 3.8z" fill="${hair}"/>`;

  const headbandSvg = hasHeadband
    ? `<path d="M20.5 27.6c3.8-2.1 19.2-2.1 23 0" fill="none" stroke="${pal.accent}" stroke-width="2.6" stroke-linecap="round"/>`
    : '';

  const outfitSvg = outfitType === 0
    ? `<path d="M12 60c2.5-10.5 10.2-15.5 20-15.5S49.5 49.5 52 60z" fill="${pal.cloth}"/><path d="M25.5 44.8 32 51l6.5-6.2" fill="none" stroke="${pal.trim}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    : outfitType === 1
      ? `<path d="M12 60c2.5-10.5 10.2-15.5 20-15.5S49.5 49.5 52 60z" fill="${pal.cloth}"/><path d="M21 48c4 3 18 3 22 0" fill="none" stroke="${pal.accent}" stroke-width="4" stroke-linecap="round"/>`
      : outfitType === 2
        ? `<path d="M12 60c2.5-10.5 10.2-15.5 20-15.5S49.5 49.5 52 60z" fill="${pal.cloth}"/><polygon points="26,45 32,54 38,45" fill="${pal.extra}"/><path d="M26 45l6 9 6-9" fill="none" stroke="${pal.trim}" stroke-width="1.8" stroke-linejoin="round"/>`
        : `<path d="M12 60c2.5-10.5 10.2-15.5 20-15.5S49.5 49.5 52 60z" fill="${pal.cloth}"/><rect x="26.5" y="46.5" width="11" height="4.5" rx="2.2" fill="${pal.accent}"/><line x1="32" y1="51" x2="32" y2="60" stroke="${pal.trim}" stroke-width="1.8"/>`;

  const browSvg = browType === 0
    ? `<path d="M24.8 30.2q2.4-1.5 4.8 0M34.4 30.2q2.4-1.5 4.8 0" fill="none" stroke="${hair}" stroke-width="1.5" stroke-linecap="round"/>`
    : browType === 1
      ? `<path d="M24.8 30.5h4.6M34.6 30.5h4.6" fill="none" stroke="${hair}" stroke-width="1.4" stroke-linecap="round"/>`
      : browType === 2
        ? `<path d="M24.8 29.8l4.8 1M39.2 29.8l-4.8 1" fill="none" stroke="${hair}" stroke-width="1.6" stroke-linecap="round"/>`
        : `<path d="M24.8 30.4q2.4-1.2 4.8-.2M34.4 30.2q2.4-1.6 4.8-.4" fill="none" stroke="${hair}" stroke-width="1.5" stroke-linecap="round"/>`;

  const mouthSvg = mouthType === 0
    ? `<path d="M27.2 38.8c1.4 2.6 8.2 2.6 9.6 0" fill="none" stroke="#5b3828" stroke-width="1.9" stroke-linecap="round"/>`
    : mouthType === 1
      ? `<path d="M28.4 39.4h7.2" fill="none" stroke="#5b3828" stroke-width="1.8" stroke-linecap="round"/>`
      : mouthType === 2
        ? `<path d="M28 39c1.6 2 6.4 2 8 0" fill="none" stroke="#5b3828" stroke-width="1.8" stroke-linecap="round"/>`
        : mouthType === 3
          ? `<path d="M28 39.6c2.2.4 5.2-.3 7.6-1.5" fill="none" stroke="#5b3828" stroke-width="1.8" stroke-linecap="round"/>`
          : `<path d="M28.5 39.2c1.5 1.4 5.5 1.4 7 0" fill="none" stroke="#5b3828" stroke-width="1.7" stroke-linecap="round"/>`;

  const glassesSvg = glassType === 1
    ? `<circle cx="27" cy="33.4" r="3.6" fill="rgba(255,255,255,0.08)" stroke="${pal.trim}" stroke-width="1.5"/><circle cx="37" cy="33.4" r="3.6" fill="rgba(255,255,255,0.08)" stroke="${pal.trim}" stroke-width="1.5"/><line x1="30.6" y1="33.4" x2="33.4" y2="33.4" stroke="${pal.trim}" stroke-width="1.5"/>`
    : glassType === 2
      ? `<rect x="23.2" y="30.8" width="7.2" height="4.8" rx="1.6" fill="rgba(255,255,255,0.08)" stroke="${pal.trim}" stroke-width="1.5"/><rect x="33.6" y="30.8" width="7.2" height="4.8" rx="1.6" fill="rgba(255,255,255,0.08)" stroke="${pal.trim}" stroke-width="1.5"/><line x1="30.4" y1="33.2" x2="33.6" y2="33.2" stroke="${pal.trim}" stroke-width="1.5"/>`
      : '';

  const beardSvg = hasBeard
    ? `<path d="M22.2 36.2c.8 5.2 4.6 8.2 9.8 8.2s9-3 9.8-8.2c-2.2 2.4-5.4 3.4-9.8 3.4s-7.6-1-9.8-3.4z" fill="${hair}" opacity="0.88"/>`
    : '';

  const blushSvg = hasBlush
    ? `<circle cx="24" cy="36.5" r="2.2" fill="#e5897a" opacity="0.28"/><circle cx="40" cy="36.5" r="2.2" fill="#e5897a" opacity="0.28"/>`
    : '';

  const frecklesSvg = hasFreckles
    ? `<circle cx="24.5" cy="36.2" r="0.6" fill="#7a4c36" opacity="0.55"/><circle cx="26.2" cy="36.8" r="0.6" fill="#7a4c36" opacity="0.55"/><circle cx="37.8" cy="36.8" r="0.6" fill="#7a4c36" opacity="0.55"/><circle cx="39.5" cy="36.2" r="0.6" fill="#7a4c36" opacity="0.55"/>`
    : '';

  const earringSvg = hasEarring
    ? `<circle cx="20.4" cy="36.2" r="1.4" fill="${pal.accent}"/><circle cx="43.6" cy="36.2" r="1.4" fill="${pal.accent}"/>`
    : '';

  const lunaMoonSvg = index === 1
    ? `<path d="M14 14a5.5 5.5 0 1 0 6.8 6.8A4.4 4.4 0 1 1 14 14z" fill="${pal.accent}" opacity="0.55"/>`
    : '';

  const atlasStarSvg = index === 4
    ? `<circle cx="13" cy="15" r="1.4" fill="${pal.trim}" opacity="0.7"/><circle cx="51" cy="17" r="1.2" fill="${pal.trim}" opacity="0.6"/>`
    : '';

  return `<svg class="bot-avatar-svg" viewBox="0 0 64 64" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="${pal.bg}" stroke="${ring}" stroke-width="2.2"/>
    ${bgPatternSvg(meta.styleIndex, pal.accent)}
    ${lunaMoonSvg}${atlasStarSvg}
    ${backHairSvg}
    ${outfitSvg}
    <rect x="28.5" y="41" width="7" height="6" rx="3" fill="${skin}"/>
    <circle cx="21" cy="33.5" r="2.2" fill="${skin}"/>
    <circle cx="43" cy="33.5" r="2.2" fill="${skin}"/>
    ${earringSvg}
    <circle cx="32" cy="33" r="11.4" fill="${skin}"/>
    ${blushSvg}${frecklesSvg}
    ${beardSvg}
    ${frontHairSvg}
    ${headbandSvg}
    ${hasCap ? '' : tierCrownSvg(meta.tier, pal.accent)}
    ${browSvg}
    <circle cx="27.2" cy="33.4" r="1.6" fill="#1b2226"/>
    <circle cx="36.8" cy="33.4" r="1.6" fill="#1b2226"/>
    <circle cx="27.7" cy="32.9" r="0.5" fill="#ffffff" opacity="0.85"/>
    <circle cx="37.3" cy="32.9" r="0.5" fill="#ffffff" opacity="0.85"/>
    ${glassesSvg}
    ${mouthSvg}
    <circle cx="52" cy="52" r="5" fill="${pal.bg}" stroke="${ring}" stroke-width="1.8"/>
    <circle cx="52" cy="52" r="2.2" fill="${ring}"/>
  </svg>`;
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

export function openBotGallery({ bots, currentBot, rating, onSelect, onPlay }) {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  const metas = bots.map((_, i) => getBotMeta(i, bots));
  const recs = recommendBots(rating, bots);
  const recIndexes = new Set(recs.map(r => r.bot.index));

  let selected = Number.isInteger(currentBot) && bots[currentBot] ? currentBot : 1;
  let activeTier = 'all';
  let activeEngine = 'all';
  let query = '';

  content.innerHTML = `
    <div id="botGallery">
      <div class="gallery-head">
        <div>
          <span class="eyebrow">Adversários offline</span>
          <h2>Galeria de bots</h2>
          <p class="gallery-sub">53 perfis locais: 5 com Stockfish e 48 com Maia-3. O rating segue a escala interna do Roque.</p>
        </div>
        <div class="rating-pill"><span>Seu rating</span><strong>${rating}</strong></div>
      </div>

      <section class="rec-strip" aria-label="Recomendações para o seu rating">
        <div class="section-label">Recomendados para você</div>
        <div id="botRecs" class="rec-grid"></div>
      </section>

      <div class="gallery-filters">
        <input id="botSearch" type="search" placeholder="Buscar por nome, estilo, motor ou rating…" aria-label="Buscar adversário">
        <div id="botEngines" class="chip-row" role="group" aria-label="Filtrar por motor"></div>
      </div>
      <div class="gallery-subfilters">
        <div id="botTiers" class="chip-row" role="group" aria-label="Filtrar por nível"></div>
        <span id="botCount" class="gallery-count" role="status"></span>
      </div>

      <div id="botGrid" class="bot-grid" role="list"></div>

      <div id="botSelectedBar" class="gallery-footer"></div>
    </div>
  `;

  const recBox = document.getElementById('botRecs');
  const searchEl = document.getElementById('botSearch');
  const tiersEl = document.getElementById('botTiers');
  const enginesEl = document.getElementById('botEngines');
  const countEl = document.getElementById('botCount');
  const gridEl = document.getElementById('botGrid');
  const footerEl = document.getElementById('botSelectedBar');

  function selectBot(idx, sync = true) {
    selected = idx;
    if (sync && onSelect) onSelect(idx);
    renderRecs();
    renderGrid();
    renderFooter();
  }

  function renderRecs() {
    recBox.replaceChildren();
    for (const rec of recs) {
      const m = rec.bot;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rec-card' + (selected === m.index ? ' active' : '');
      btn.dataset.botIndex = String(m.index);
      btn.setAttribute('aria-pressed', String(selected === m.index));
      btn.innerHTML = `
        <span class="rec-avatar">${botAvatarSvg(m.index, bots)}</span>
        <span class="rec-body">
          <span class="rec-tag">${rec.tag}</span>
          <strong>${m.name} <em>${m.elo}</em></strong>
          <small>${m.engine} · ${m.style}</small>
        </span>
      `;
      btn.onclick = () => selectBot(m.index, true);
      btn.ondblclick = () => { selectBot(m.index, true); if (onPlay) onPlay(m.index); };
      recBox.append(btn);
    }
  }

  function renderFilters() {
    enginesEl.replaceChildren();
    for (const [key, label] of [['all', 'Todos (53)'], ['maia', 'Maia-3 (48)'], ['stockfish', 'Stockfish (5)']]) {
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
      const total = tier.id === 'all' ? metas.length : metas.filter(m => m.tier === tier.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (activeTier === tier.id ? ' active' : '');
      b.dataset.tier = tier.id;
      b.setAttribute('aria-pressed', String(activeTier === tier.id));
      b.textContent = `${tier.label} (${total})`;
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
      const hay = normalize(`${m.name} ${m.elo} ${m.engine} ${m.style} ${m.tierLabel} ${m.personality}`);
      return hay.includes(q);
    });

    countEl.textContent = `${filtered.length} de ${metas.length} adversários`;
    gridEl.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = 'Nenhum adversário encontrado com esses filtros.';
      gridEl.append(empty);
      return;
    }

    for (const m of filtered) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'bot-card' + (selected === m.index ? ' active' : '');
      card.dataset.botIndex = String(m.index);
      card.setAttribute('role', 'listitem');
      card.setAttribute('aria-pressed', String(selected === m.index));
      const badge = selected === m.index
        ? '<span class="bot-flag selected">Selecionado</span>'
        : recIndexes.has(m.index)
          ? '<span class="bot-flag rec">Recomendado</span>'
          : '';
      card.innerHTML = `
        <div class="bot-card-top">
          <span class="bot-card-avatar">${botAvatarSvg(m.index, bots)}</span>
          <div class="bot-card-id">
            <div class="bot-card-name"><strong>${m.name}</strong><span class="bot-elo">${m.elo}</span></div>
            <div class="bot-tags">
              <span class="tag engine-${m.engineKey}">${m.engine}</span>
              <span class="tag">${m.style}</span>
              <span class="tag tag-archetype">${m.archetype}</span>
            </div>
          </div>
          ${badge}
        </div>
        <p class="bot-card-note">${m.personality}</p>
      `;
      card.onclick = () => selectBot(m.index, true);
      card.ondblclick = () => { selectBot(m.index, true); if (onPlay) onPlay(m.index); };
      gridEl.append(card);
    }
  }

  function renderFooter() {
    const m = metas[selected] || metas[0];
    footerEl.innerHTML = `
      <div class="selected-preview">
        <span class="selected-avatar">${botAvatarSvg(m.index, bots)}</span>
        <div class="selected-info">
          <div class="selected-title"><strong>${m.name}</strong> · <span>${m.elo}</span> · <em>${m.tierLabel} · ${m.archetype}</em></div>
          <p>${m.personality} “${m.motto}”</p>
        </div>
      </div>
      <div class="selected-actions">
        <button type="button" id="botConfirm">Usar adversário</button>
        <button type="button" id="botStartMatch" class="primary">Selecionar e jogar</button>
      </div>
    `;
    document.getElementById('botConfirm').onclick = () => {
      if (onSelect) onSelect(selected);
      modal.close();
    };
    document.getElementById('botStartMatch').onclick = () => {
      if (onSelect) onSelect(selected);
      modal.close();
      if (onPlay) onPlay(selected);
    };
  }

  searchEl.oninput = () => {
    query = searchEl.value;
    renderGrid();
  };

  renderFilters();
  renderRecs();
  renderGrid();
  renderFooter();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
