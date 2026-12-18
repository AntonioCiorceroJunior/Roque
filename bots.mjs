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
  },
  legend: {
    start: ['Simulação · nível estimado pronta para a partida.'],
    opening: ['Abertura identificada: {opening}.'],
    castle: ['Roque concluído; segurança do rei reforçada.'],
    playerCapture: ['Captura registrada no tabuleiro.'],
    botCapture: ['Captura executada pela simulação.'],
    playerCheck: ['Xeque aplicado sobre o rei adversário.'],
    botCheck: ['Xeque! Confira saída, bloqueio ou captura.'],
    win: ['Vitória registrada contra este perfil simulado.'],
    loss: ['Partida encerrada. Use a revisão para analisar os momentos críticos.'],
    draw: ['Empate registrado contra este perfil simulado.']
  },
  napoleon: {
    start: ['Simulação · interpretação livre em faixa casual pronta para a partida.'],
    opening: ['Abertura identificada: {opening}.'],
    castle: ['Roque concluído; segurança do rei reforçada.'],
    playerCapture: ['Captura registrada no tabuleiro.'],
    botCapture: ['Captura executada nesta interpretação livre.'],
    playerCheck: ['Xeque aplicado sobre o rei adversário.'],
    botCheck: ['Xeque! Confira saída, bloqueio ou captura.'],
    win: ['Vitória registrada contra esta interpretação livre.'],
    loss: ['Partida encerrada. Use a revisão para estudar os lances decisivos.'],
    draw: ['Empate registrado nesta interpretação livre.']
  },
  engine: {
    start: ['Motor offline pronto · nível estimado interno.'],
    opening: ['Abertura registrada: {opening}.'],
    castle: ['Roque concluído no tabuleiro.'],
    playerCapture: ['Troca de material registrada.'],
    botCapture: ['Captura calculada pelo motor offline.'],
    playerCheck: ['Xeque aplicado ao motor.'],
    botCheck: ['Xeque do motor! Avalie a melhor defesa.'],
    win: ['Vitória registrada contra o motor offline.'],
    loss: ['Partida encerrada. Confira os lances críticos na revisão.'],
    draw: ['Empate registrado contra o motor offline.']
  }
};

const PIECE_PATHS = {
  king: '<path d="M53 23h4v4h4v4h-4v3c4.6 1.5 8 5.8 8 11 0 5.3-3.1 9.5-7.4 11.4L61 69H39l3.4-12.6C38.1 54.5 35 50.3 35 45c0-5.2 3.4-9.5 8-11v-3h-4v-4h4v-4h4v4h6zM36 71h28v4H36z"/>',
  queen: '<path d="M35 34l6 12 9-14 9 14 6-12-3 24H38l-3-24zm3 27h24l2 8H36l2-8zm-2 10h28v4H36v-4z"/><circle cx="35" cy="31" r="2.6"/><circle cx="50" cy="28" r="2.8"/><circle cx="65" cy="31" r="2.6"/>',
  rook: '<path d="M37 28h6v6h4v-6h6v6h4v-6h6v12l-4 4v17l4 6H37l4-6V44l-4-4V28zm-1 43h28v4H36v-4z"/>',
  bishop: '<path d="M50 25a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-1.5 10.5c-5.4 3-8.5 8.2-8.5 14.3 0 4.3 1.7 7.8 4.4 10.2L41 69h18l-3.4-9c2.7-2.4 4.4-5.9 4.4-10.2 0-6.1-3.1-11.3-8.5-14.3L50 38l-1.5-2.5zM36 71h28v4H36v-4z"/>',
  knight: '<path d="M40 69l4.2-12.2-6.8-3.2c-2-1-2.8-3.4-1.8-5.4l6.8-12.4-3.1-6.8h6.4c10.3 0 18.3 7.5 18.3 17.8 0 8.2-2.2 14.8-4.4 20.2L59 69H40zm-4 2h28v4H36v-4z"/>',
  pawn: '<path d="M50 28a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-6.5 19h13c.8 6.8 3.1 13.8 6.5 20H37c3.4-6.2 5.7-13.2 6.5-20zM36 71h28v4H36v-4z"/>'
};

const COUNTRY_NAMES = {
  US: 'EUA',
  NO: 'Noruega',
  CN: 'China',
  FR: 'França',
  RU: 'Rússia',
  LV: 'Letônia',
  IN: 'Índia',
  AR: 'Argentina',
  BR: 'Brasil',
  CU: 'Cuba',
  HU: 'Hungria',
  UZ: 'Uzbequistão',
  DE: 'Alemanha'
};

const LEGEND_TRAIN_TIPS = {
  fischer: 'Jogo ativo no centro, precisão tática e punir peças fora de lugar.',
  carlsen: 'Converter pequenas vantagens, melhorar peças com calma e técnica de finais.',
  nakamura: 'Recursos táticos em posições agudas e defesa rápida sob pressão.',
  ding: 'Estrutura sólida, defesa paciente e contra-ataque pelo centro.',
  firouzja: 'Iniciativa criativa nas alas e ataque direto contra o rei.',
  mvl: 'Cálculo concreto em linhas abertas e contra-ataque dinâmico.',
  kasparov: 'Ganhar iniciativa cedo, ativar todas as peças e pressionar o roque.',
  karpov: 'Profilaxia, impedir os planos do rival e restringir espaço aos poucos.',
  tal: 'Enxergar sacrifícios táticos e manter o rei seguro sob ataque intenso.',
  kramnik: 'Estruturas sólidas, trocas favoráveis e transição limpa para o final.',
  nepo: 'Ritmo ágil, atenção a golpes táticos e pressão em colunas abertas.',
  anand: 'Desenvolvimento harmonioso, cálculo rápido e versatilidade entre ataque e defesa.',
  gukesh: 'Cálculo profundo em posições tensas e paciência em lutas estratégicas.',
  prag: 'Desenvolvimento clássico limpo, segurança do rei e controle posicional.',
  arjun: 'Posições desequilibradas, trocas afiadas e luta sem medo de complicações.',
  oro: 'Desenvoltura tática desde a abertura e peças leves muito ativas.',
  supi: 'Criatividade tática, golpes inesperados e iniciativa no meio-jogo.',
  krikor: 'Aberturas bem estruturadas, planos claros e tática em posições sólidas.',
  capablanca: 'Simplicidade nos planos, economia de lances e finais de torres e peões.',
  polgar: 'Iniciativa destemida, ataque ao rei e manter a dama ativa em combinações.',
  morphy: 'Desenvolver rápido, rocar cedo e abrir linhas contra um rei atrasado.',
  napoleon: 'Defender ataques diretos cedo e aproveitar brechas quando o rival avança demais.',
  abdusattorov: 'Trocas dinâmicas, contra-jogo ativo e precisão em momentos críticos.',
  keymer: 'Disciplina posicional, controle das casas centrais e progresso metódico.',
  caruana: 'Preparação sólida no centro, cálculo objetivo e rigor em cada lance.',
  bacrot: 'Equilíbrio clássico, segurança do rei e decisões firmes sem riscos desnecessários.'
};

const STYLE_TRAIN_FALLBACKS = [
  'Equilíbrio entre ataque, defesa e transição segura para o final.',
  'Proteger o rei cedo e responder a ataques diretos com calma.',
  'Conferir cada peça desprotegida e calcular trocas táticas.',
  'Controlar o centro e melhorar a posição das peças passo a passo.',
  'Desenvolver peças leves com harmonia e completar o roque.'
];

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function flagInnerSvg(code) {
  const c = String(code || '').toUpperCase();
  switch (c) {
    case 'BR':
      return '<rect width="18" height="12" rx="1.6" fill="#15803d"/><polygon points="9,1.8 16.2,6 9,10.2 1.8,6" fill="#facc15"/><circle cx="9" cy="6" r="2.4" fill="#1d4ed8"/><path d="M7.1 5.7c1.2-.5 2.7-.4 3.8.5" stroke="#f8fafc" stroke-width="0.6" fill="none"/>';
    case 'FR':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect width="6" height="12" rx="1.2" fill="#1d4ed8"/><rect x="12" width="6" height="12" rx="1.2" fill="#dc2626"/>';
    case 'US':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect y="0" width="18" height="2" fill="#dc2626"/><rect y="4" width="18" height="2" fill="#dc2626"/><rect y="8" width="18" height="2" fill="#dc2626"/><rect y="10.5" width="18" height="1.5" fill="#dc2626"/><rect width="8.5" height="6.5" rx="1" fill="#1e3a8a"/><circle cx="2.6" cy="2.3" r="0.65" fill="#f8fafc"/><circle cx="5.7" cy="2.3" r="0.65" fill="#f8fafc"/><circle cx="4.1" cy="4.4" r="0.65" fill="#f8fafc"/>';
    case 'NO':
      return '<rect width="18" height="12" rx="1.6" fill="#c8102e"/><rect x="5" width="3.4" height="12" fill="#f8fafc"/><rect y="4.3" width="18" height="3.4" fill="#f8fafc"/><rect x="5.9" width="1.6" height="12" fill="#00205b"/><rect y="5.2" width="18" height="1.6" fill="#00205b"/>';
    case 'CN':
      return '<rect width="18" height="12" rx="1.6" fill="#d62828"/><circle cx="4.6" cy="4.2" r="1.5" fill="#facc15"/><circle cx="7.8" cy="2.4" r="0.55" fill="#facc15"/><circle cx="8.6" cy="4.1" r="0.55" fill="#facc15"/><circle cx="7.9" cy="5.8" r="0.55" fill="#facc15"/>';
    case 'RU':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect y="4" width="18" height="4" fill="#1d4ed8"/><rect y="8" width="18" height="4" rx="1" fill="#dc2626"/>';
    case 'LV':
      return '<rect width="18" height="12" rx="1.6" fill="#9e1b32"/><rect y="4.8" width="18" height="2.4" fill="#f8fafc"/>';
    case 'IN':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect width="18" height="4" rx="1" fill="#f97316"/><rect y="8" width="18" height="4" rx="1" fill="#15803d"/><circle cx="9" cy="6" r="1.35" fill="none" stroke="#1e3a8a" stroke-width="0.7"/>';
    case 'AR':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect width="18" height="4" rx="1" fill="#60a5fa"/><rect y="8" width="18" height="4" rx="1" fill="#60a5fa"/><circle cx="9" cy="6" r="1.3" fill="#f59e0b"/>';
    case 'CU':
      return '<rect width="18" height="12" rx="1.6" fill="#1d4ed8"/><rect y="2.4" width="18" height="2.4" fill="#f8fafc"/><rect y="7.2" width="18" height="2.4" fill="#f8fafc"/><polygon points="0,0.4 7.8,6 0,11.6" fill="#dc2626"/><circle cx="2.7" cy="6" r="1" fill="#f8fafc"/>';
    case 'HU':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect width="18" height="4" rx="1" fill="#ce2939"/><rect y="8" width="18" height="4" rx="1" fill="#477050"/>';
    case 'UZ':
      return '<rect width="18" height="12" rx="1.6" fill="#f8fafc"/><rect width="18" height="3.8" rx="1" fill="#0ea5e9"/><rect y="3.8" width="18" height="0.7" fill="#dc2626"/><rect y="7.5" width="18" height="0.7" fill="#dc2626"/><rect y="8.2" width="18" height="3.8" rx="1" fill="#16a34a"/>';
    case 'DE':
      return '<rect width="18" height="12" rx="1.6" fill="#18181b"/><rect y="4" width="18" height="4" fill="#dc2626"/><rect y="8" width="18" height="4" rx="1" fill="#eab308"/>';
    default:
      return '';
  }
}

function miniFlagSvg(code, cls = 'roque-flag-svg') {
  const inner = flagInnerSvg(code);
  if (!inner) return '';
  return `<svg class="${cls}" viewBox="0 0 18 12" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${inner}<rect x="0.3" y="0.3" width="17.4" height="11.4" rx="1.5" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="0.65"/></svg>`;
}

let portraitErrorBound = false;
function ensurePortraitFallbackListener() {
  if (portraitErrorBound || typeof document === 'undefined') return;
  portraitErrorBound = true;
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('roque-portrait-img')) return;
    img.hidden = true;
    const host = img.closest('.roque-legend-portrait');
    if (host) {
      host.classList.add('is-fallback');
      const fallback = host.querySelector('.roque-portrait-fallback');
      if (fallback) fallback.removeAttribute('aria-hidden');
    }
  }, true);
}
ensurePortraitFallbackListener();

function monogramFromName(name) {
  const parts = String(name || 'M').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return String(name || 'M').slice(0, 2).toUpperCase();
}

function legendFallbackSvg(profile, details) {
  const name = profile?.[0] || 'Mestre';
  const [, , accent] = Array.isArray(details?.palette) && details.palette.length >= 3
    ? details.palette
    : ['#1f364d', '#11202e', '#eab308'];
  const monogram = String(details?.monogram || monogramFromName(name)).toUpperCase();
  const monoSize = monogram.length >= 3 ? 21 : 27;
  const monoTrack = monogram.length >= 3 ? '-0.6' : '0.4';
  const piecePath = PIECE_PATHS[details?.piece] || PIECE_PATHS.knight;
  const country = String(details?.country || '').toUpperCase();
  const countryPill = country
    ? `<rect x="52" y="8" width="20" height="12" rx="4" fill="rgba(0,0,0,0.28)" stroke="rgba(255,255,255,0.2)" stroke-width="0.6"/><text x="62" y="16.5" text-anchor="middle" fill="#eef4f8" font-family="Nunito Sans, system-ui, -apple-system, sans-serif" font-weight="800" font-size="7.5" letter-spacing="0.4">${esc(country)}</text>`
    : '';
  const fictionalMark = details?.fictional
    ? `<g opacity="0.92"><circle cx="32" cy="67" r="1.4" fill="${accent}"/><text x="40" y="69.5" text-anchor="middle" fill="${accent}" font-family="Nunito Sans, system-ui, -apple-system, sans-serif" font-weight="800" font-size="6.4" letter-spacing="0.8">LIVRE</text><circle cx="48" cy="67" r="1.4" fill="${accent}"/></g>`
    : `<circle cx="40" cy="66.5" r="1.6" fill="${accent}" opacity="0.72"/>`;

  return `<svg class="roque-emblem-svg" viewBox="0 0 80 80" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><circle cx="66" cy="14" r="24" fill="${accent}" opacity="0.11"/><circle cx="14" cy="70" r="22" fill="#ffffff" opacity="0.05"/><rect x="3" y="3" width="74" height="74" rx="13" fill="none" stroke="${accent}" stroke-opacity="0.34" stroke-width="1.2"/><g opacity="0.2" fill="#ffffff">${piecePath}</g>${countryPill}<text x="40" y="51" text-anchor="middle" fill="#f8fafc" font-family="Nunito Sans, system-ui, -apple-system, sans-serif" font-weight="900" font-size="${monoSize}" letter-spacing="${monoTrack}">${esc(monogram)}</text><rect x="25" y="57.5" width="30" height="2.8" rx="1.4" fill="${accent}" opacity="0.92"/>${fictionalMark}</svg>`;
}

function legendAvatarSvg(profile, details) {
  ensurePortraitFallbackListener();
  const name = profile?.[0] || 'Mestre';
  const id = details?.id ? String(details.id).trim() : '';
  const [bg1, bg2] = Array.isArray(details?.palette) && details.palette.length >= 2
    ? details.palette
    : ['#1f364d', '#11202e'];
  const country = String(details?.country || '').toUpperCase();
  const countryLabel = details?.countryLabel || (country ? COUNTRY_NAMES[country] || country : '');
  const flagSvgMarkup = miniFlagSvg(country, 'roque-flag-svg');
  const flagBadge = flagSvgMarkup
    ? `<span class="roque-portrait-flag" title="${esc(countryLabel || country)}" aria-hidden="true">${flagSvgMarkup}</span>`
    : '';
  const fallbackSvg = legendFallbackSvg(profile, details);
  const altText = `Retrato de ${name}${countryLabel ? ` (${countryLabel})` : ''}`;
  const hasPortraitFile = /^[a-z0-9_-]+$/i.test(id);
  const imgMarkup = hasPortraitFile
    ? `<img class="roque-portrait-img" src="./portraits/${encodeURIComponent(id)}.jpg" alt="${esc(altText)}" loading="eager" decoding="async">`
    : '';

  return `<span class="roque-portrait roque-legend-portrait${details?.fictional ? ' is-fictional' : ''}${hasPortraitFile ? '' : ' is-fallback'}" data-portrait-id="${esc(id)}" style="background:linear-gradient(145deg,${bg1} 0%,${bg2} 100%);"><span class="roque-portrait-fallback" role="img" aria-label="Monograma de ${esc(name)}"${hasPortraitFile ? ' aria-hidden="true"' : ''}>${fallbackSvg}</span>${imgMarkup}${flagBadge}</span>`;
}

function engineAvatarSvg(profile, details) {
  const id = String(details?.id || 'engine');
  const isStockfish = details?.engine === 'stockfish' || id === 'stockfish';
  const [bg1, bg2, accent] = Array.isArray(details?.palette) && details.palette.length >= 3
    ? details.palette
    : (isStockfish ? ['#132a2e', '#0a181b', '#4fd1c5'] : ['#281d3d', '#161024', '#f6ad55']);

  const innerArt = isStockfish
    ? `
      <g stroke="${accent}" stroke-opacity="0.22" stroke-width="1" fill="none">
        <path d="M16 12v56M64 12v56M12 20h56M12 60h56"/>
      </g>
      <g stroke="${accent}" stroke-width="1.8" stroke-linecap="round" fill="none">
        <path d="M28 15v5M36 15v5M44 15v5M52 15v5"/>
        <path d="M28 60v5M36 60v5M44 60v5M52 60v5"/>
        <path d="M15 28h5M15 36h5M15 44h5M15 52h5"/>
        <path d="M60 28h5M60 36h5M60 44h5M60 52h5"/>
      </g>
      <rect x="21" y="21" width="38" height="38" rx="9" fill="rgba(8,22,26,0.78)" stroke="${accent}" stroke-width="1.8"/>
      <polygon points="40,26 52,36 47,48 33,48 28,36" fill="${accent}" opacity="0.2"/>
      <path d="M31 40l9-10 9 10-4.5 9h-9z" fill="none" stroke="#eefafa" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="40" cy="39" r="2.6" fill="${accent}"/>
      <rect x="24" y="62.5" width="32" height="11" rx="4" fill="rgba(0,0,0,0.38)" stroke="${accent}" stroke-opacity="0.45" stroke-width="0.8"/>
      <text x="40" y="70.3" text-anchor="middle" fill="#e6fffa" font-family="Nunito Sans, system-ui, -apple-system, sans-serif" font-weight="900" font-size="7.2" letter-spacing="0.6">SF 17.1</text>
    `
    : `
      <g stroke="${accent}" stroke-opacity="0.34" stroke-width="1.3" fill="none">
        <line x1="20" y1="24" x2="40" y2="18"/><line x1="40" y1="18" x2="60" y2="24"/>
        <line x1="20" y1="24" x2="18" y2="46"/><line x1="60" y1="24" x2="62" y2="46"/>
        <line x1="18" y1="46" x2="40" y2="56"/><line x1="62" y1="46" x2="40" y2="56"/>
        <line x1="20" y1="24" x2="40" y2="38"/><line x1="60" y1="24" x2="40" y2="38"/>
        <line x1="18" y1="46" x2="40" y2="38"/><line x1="62" y1="46" x2="40" y2="38"/>
      </g>
      <circle cx="40" cy="38" r="16" fill="rgba(20,13,34,0.72)" stroke="${accent}" stroke-width="1.6"/>
      <g fill="${accent}">
        <circle cx="20" cy="24" r="3"/><circle cx="40" cy="18" r="3"/><circle cx="60" cy="24" r="3"/>
        <circle cx="18" cy="46" r="3"/><circle cx="62" cy="46" r="3"/><circle cx="40" cy="56" r="2.6"/>
      </g>
      <path d="M34 48l2.2-6.5-3.6-1.7c-1-.5-1.5-1.8-.9-2.8l3.5-6.4-1.6-3.4h3.5c5.5 0 9.6 4 9.6 9.5 0 4.3-1.2 7.8-2.4 11.3H34z" fill="#faf5ff"/>
      <circle cx="38.2" cy="32.4" r="1.2" fill="#221636"/>
      <rect x="23" y="62.5" width="34" height="11" rx="4" fill="rgba(0,0,0,0.38)" stroke="${accent}" stroke-opacity="0.45" stroke-width="0.8"/>
      <text x="40" y="70.3" text-anchor="middle" fill="#fff7ed" font-family="Nunito Sans, system-ui, -apple-system, sans-serif" font-weight="900" font-size="7.2" letter-spacing="0.6">MAIA-3</text>
    `;

  return `<span class="roque-portrait roque-emblem roque-emblem-engine" data-emblem-id="${esc(id)}" aria-hidden="true" style="background:linear-gradient(145deg,${bg1} 0%,${bg2} 100%);"><svg class="roque-emblem-svg" viewBox="0 0 80 80" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="38" r="32" fill="${accent}" opacity="0.09"/><rect x="3" y="3" width="74" height="74" rx="13" fill="none" stroke="${accent}" stroke-opacity="0.42" stroke-width="1.3"/>${innerArt}</svg></span>`;
}

export function tierForElo(elo) {
  return TIERS.find(t => t.id !== 'all' && elo >= t.min && elo <= t.max) || TIERS[1];
}

export function getBotMeta(index, bots) {
  const profile = bots[index] || bots[0];
  const [name, elo, , , randomChance = 0, styleIndex, temperature, rawDetails] = profile;
  const details = rawDetails && typeof rawDetails === 'object' ? rawDetails : null;
  const kind = details?.kind === 'legend' || details?.kind === 'engine' ? details.kind : 'bot';
  const id = details?.id ? String(details.id) : '';
  const country = details?.country ? String(details.country).toUpperCase() : '';
  const countryLabel = details?.countryLabel || (country ? COUNTRY_NAMES[country] || country : '');
  const aliases = Array.isArray(details?.aliases) ? details.aliases : [];
  const fictional = Boolean(details?.fictional);
  const tier = tierForElo(elo);

  if (kind === 'legend') {
    const safeStyleIndex = Number.isInteger(styleIndex) && STYLES[styleIndex] ? styleIndex : 0;
    const style = STYLES[safeStyleIndex];
    const engineKey = details?.engine === 'stockfish' ? 'stockfish' : 'maia';
    const engine = engineKey === 'stockfish' ? 'Stockfish' : 'Maia-3';
    const rawFide = details?.fide && typeof details.fide === 'object' ? details.fide : null;
    const parsedFideRating = rawFide && rawFide.rating !== null && rawFide.rating !== undefined && rawFide.rating !== ''
      ? Number(rawFide.rating)
      : null;
    const fideRating = Number.isFinite(parsedFideRating) && parsedFideRating > 0 ? Math.round(parsedFideRating) : null;
    const fidePeriod = rawFide?.period ? String(rawFide.period).trim() : '';
    const fideYearMatch = fidePeriod.match(/\b(1[89]\d{2}|20\d{2})\b/);
    const fide = {
      rating: fideRating,
      period: fidePeriod,
      year: fideYearMatch ? fideYearMatch[1] : fidePeriod,
      current: rawFide?.current, peak: details?.peak,
      url: rawFide?.url ? String(rawFide.url).trim() : '',
      note: rawFide?.note ? String(rawFide.note).trim() : ''
    };
    const disclaimer = fictional
      ? 'Simulação · nível estimado · interpretação livre'
      : 'Simulação · nível estimado';
    const personality = details?.description || STYLE_NOTES[safeStyleIndex];
    const trainTip = details?.trainTip || LEGEND_TRAIN_TIPS[id] || STYLE_TRAIN_FALLBACKS[safeStyleIndex] || STYLE_TRAIN_FALLBACKS[0];

    return {
      index,
      id,
      kind,
      kindLabel: 'Mestre',
      filterKey: 'legend',
      isCustom: true,
      fictional,
      country,
      countryLabel,
      aliases,
      disclaimer,
      fide,
      trainTip,
      name,
      elo,
      engine,
      engineKey,
      tier: tier.id,
      tierLabel: tier.label,
      style,
      styleIndex: safeStyleIndex,
      pace: fictional ? 'Interpretação livre' : style,
      archetype: fictional ? 'Interpretação livre' : 'Mestre',
      voice: fictional ? 'napoleon' : 'legend',
      motto: '',
      summary: 'Simulação · nível estimado',
      personality,
      traits: [fictional ? 'Interpretação livre' : 'Mestre', style, countryLabel || 'Simulação']
    };
  }

  if (kind === 'engine') {
    const isStockfishEngine = details?.engine === 'stockfish' || id === 'stockfish';
    const safeStyleIndex = Number.isInteger(styleIndex) && STYLES[styleIndex] ? styleIndex : 0;
    const engine = isStockfishEngine ? 'Stockfish' : 'Maia-3';
    const engineKey = isStockfishEngine ? 'stockfish' : 'maia';
    const style = isStockfishEngine ? 'Cálculo direto' : 'Rede neural humana';
    const pace = isStockfishEngine ? 'Força de cálculo' : 'Padrão humano';
    const disclaimer = 'Simulação · nível estimado';
    const personality = details?.description || 'Motor offline local para partidas e treino sem internet.';

    return {
      index,
      id,
      kind,
      kindLabel: 'Motor',
      filterKey: 'engine',
      isCustom: true,
      fictional: false,
      country: '',
      countryLabel: '',
      aliases,
      disclaimer,
      name,
      elo,
      engine,
      engineKey,
      tier: tier.id,
      tierLabel: tier.label,
      style,
      styleIndex: safeStyleIndex,
      pace,
      archetype: 'Motor offline',
      voice: 'engine',
      motto: '',
      summary: 'Motor offline · nível estimado',
      personality,
      traits: ['Motor offline', style, 'Nível estimado']
    };
  }

  const isMaia = profile.length > 5;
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
    id: '',
    kind: 'bot',
    kindLabel: 'Bot',
    filterKey: isMaia ? 'maia' : 'stockfish',
    isCustom: false,
    fictional: false,
    country: '',
    countryLabel: '',
    aliases: [],
    disclaimer: '',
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
  const hasList = Array.isArray(bots) && bots.length > 0;
  const max = hasList ? bots.length - 1 : 52;
  const n = Number(index);
  const idx = Number.isInteger(n) && n >= 0 && n <= max ? n : 0;
  const profile = hasList ? bots[idx] : null;
  const details = profile && profile[7] && typeof profile[7] === 'object' ? profile[7] : null;
  if (details?.kind === 'engine') return engineAvatarSvg(profile, details);
  if (details?.kind === 'legend' || idx >= 53) return legendAvatarSvg(profile, details || { id: 'legend-' + idx });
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
  const normalMetas = metas.filter(m => m.kind === 'bot');
  const pool = rating < 1950 && normalMetas.length >= 3 ? normalMetas : metas;
  const maxElo = Math.max(...pool.map(m => m.elo), 2180);

  const pickClosest = (target, exclude = new Set()) => {
    let best = null;
    let bestScore = Infinity;
    for (const m of pool) {
      if (exclude.has(m.index)) continue;
      const diff = Math.abs(m.elo - target);
      const maiaBonus = m.kind === 'bot' && m.engineKey === 'maia' ? -8 : 0;
      const botBonus = m.kind === 'bot' ? -12 : 0;
      const score = diff + maiaBonus + botBonus;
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
  const challenge = pickClosest(Math.min(maxElo, rating + 140), used);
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
  const legendCount = metas.filter(m => m.kind === 'legend').length;
  const engineCount = metas.filter(m => m.kind === 'engine').length;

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
            <span class="gallery-eyebrow">${metas.length} adversários offline</span>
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
            <input id="botSearch" type="search" placeholder="Buscar nome, apelido, país, estilo…" aria-label="Buscar adversário">
            <div id="botEngines" class="chip-row engine-row" role="group" aria-label="Filtrar por categoria ou motor"></div>
          </div>
          <div class="gallery-subfilters">
            <div id="botTiers" class="chip-row tier-row" role="group" aria-label="Filtrar por nível"></div>
            <span id="botCount" class="gallery-count" role="status"></span>
          </div>
        </div>

        <div id="botGrid" class="bot-grid" role="region" aria-label="Adversários agrupados por categoria e dificuldade"></div>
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

    let topBadges = '';
    if (m.kind === 'legend') {
      const flagHtml = m.country ? miniFlagSvg(m.country, 'spotlight-flag-svg') : '';
      const countryText = m.countryLabel || 'Mestre';
      topBadges = `
        <span class="spotlight-tier is-legend-badge">${flagHtml}<span>${esc(countryText)}</span></span>
        <span class="spotlight-engine engine-legend${m.fictional ? ' is-fictional' : ''}">${m.fictional ? 'Interpretação livre' : 'Mestre · Simulação'}</span>
      `;
    } else if (m.kind === 'engine') {
      topBadges = `
        <span class="spotlight-tier is-engine-badge">Motor offline</span>
        <span class="spotlight-engine engine-${m.engineKey}">${esc(m.engine)}</span>
      `;
    } else {
      topBadges = `
        <span class="spotlight-tier">${esc(m.tierLabel)}</span>
        <span class="spotlight-engine engine-${m.engineKey}">${esc(m.engine)}</span>
      `;
    }

    let middleBlock = '';
    if (m.kind === 'legend') {
      const hasFide = m.fide && m.fide.rating != null;
      const noteAttr = m.fide?.note ? ` title="${esc(m.fide.note)}"` : '';
      if (hasFide) {
        const periodHtml = m.fide.period ? ` <span class="spotlight-fide-period">${esc(m.fide.period)}</span>` : '';
        middleBlock = `
          <div class="spotlight-fide-card"${noteAttr}>
            <div class="spotlight-fide-row">
              <span class="spotlight-fide-label">${m.fide.current ? "FIDE clássico" : "Pico FIDE clássico"}</span>
              <strong class="spotlight-fide-value">${m.fide.rating}${periodHtml}</strong>
            </div>
            <span class="spotlight-fide-sub">${m.fide.current && m.fide.peak?.rating ? `Pico FIDE clássico · ${m.fide.peak.rating} (${esc(m.fide.peak.period)})` : "Dados do jogador"} · força simulada aproximada</span>
          </div>
        `;
      } else {
        middleBlock = `
          <div class="spotlight-fide-card is-no-fide${m.fictional ? ' is-fictional' : ''}"${noteAttr}>
            <div class="spotlight-fide-row">
              <span class="spotlight-fide-label">Nível estimado</span>
              <strong class="spotlight-fide-value">${m.elo}</strong>
            </div>
            <span class="spotlight-fide-sub">Sem rating FIDE · ${m.fictional ? 'interpretação livre' : 'força simulada aproximada'}</span>
          </div>
        `;
      }
    } else if (m.isCustom) {
      middleBlock = `
        <div class="spotlight-notice is-engine-notice">
          <strong>${esc(m.disclaimer)}</strong>
          <span>Nível interno virtual de dificuldade; não equivale a rating oficial.</span>
        </div>
      `;
    } else {
      middleBlock = `<div class="spotlight-motto">“${esc(m.motto)}”</div>`;
    }

    const identityElo = m.kind === 'legend'
      ? ''
      : `<span class="spotlight-elo" title="${m.isCustom ? 'Nível interno estimado de dificuldade' : 'Rating do adversário'}">${m.elo}</span>`;

    const metaLine = m.kind === 'legend'
      ? `Estilo · ${esc(m.style)}`
      : `${esc(m.archetype)} · ${esc(m.style)}`;

    const trainBlock = m.kind === 'legend' && m.trainTip
      ? `
        <div class="spotlight-train">
          <span class="spotlight-train-label">Para treinar</span>
          <p class="spotlight-train-text">${esc(m.trainTip)}</p>
        </div>
      `
      : '';

    spotlightEl.innerHTML = `
      <div class="spotlight-body${m.kind === 'legend' ? ' is-legend-body' : ''}">
        <div class="spotlight-top">${topBadges}</div>

        <div class="spotlight-hero${m.kind === 'legend' ? ' is-legend-hero' : ''}">
          <div class="spotlight-portrait${m.kind === 'legend' ? ' is-legend-portrait' : ''}">${botAvatarSvg(m.index, bots)}</div>
          ${rec ? `<span class="spotlight-rec-pill">${esc(rec.tag)}</span>` : ''}
        </div>

        <div class="spotlight-copy">
          <div class="spotlight-identity">
            <h3 class="spotlight-name">${esc(m.name)}</h3>
            ${identityElo}
          </div>

          <div class="spotlight-meta">${metaLine}</div>

          ${middleBlock}

          <p class="spotlight-desc">${esc(m.personality)}</p>

          ${trainBlock}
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
        <button type="button" id="botStartMatch" class="spotlight-play primary">Jogar com ${esc(m.name)}</button>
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
      const recEloText = m.kind === 'legend'
        ? (m.fide?.rating != null ? `FIDE ${m.fide.rating}` : `Est. ${m.elo}`)
        : String(m.elo);
      btn.innerHTML = `
        <span class="rec-tag">${esc(rec.tag)}</span>
        <span class="rec-id"><strong>${esc(m.name)}</strong><em>${esc(recEloText)}</em></span>
      `;
      btn.onclick = () => selectBot(m.index, true);
      btn.ondblclick = () => playSelected(m.index);
      recBox.append(btn);
    }
  }

  function renderFilters() {
    enginesEl.replaceChildren();
    const filterItems = [
      { key: 'all', label: 'Todos', cls: '' },
      { key: 'maia', label: 'Maia-3', cls: '' },
      { key: 'stockfish', label: 'Stockfish', cls: '' }
    ];
    if (legendCount > 0) filterItems.push({ key: 'legend', label: 'Mestres', cls: 'chip-legend', count: legendCount });
    if (engineCount > 0) filterItems.push({ key: 'engine', label: 'Motores', cls: 'chip-engine', count: engineCount });

    for (const item of filterItems) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (item.cls ? ' ' + item.cls : '') + (activeEngine === item.key ? ' active' : '');
      b.dataset.engine = item.key;
      if (item.key === 'legend' || item.key === 'engine') b.dataset.kind = item.key;
      b.setAttribute('aria-pressed', String(activeEngine === item.key));
      b.innerHTML = item.count != null
        ? `<span>${esc(item.label)}</span><em class="chip-count">${item.count}</em>`
        : esc(item.label);
      b.onclick = () => {
        activeEngine = item.key;
        if (item.key === 'legend' || item.key === 'engine') activeTier = 'all';
        renderFilters();
        renderGrid();
      };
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

  function buildCard(m) {
    const isSelected = selected === m.index;
    const isRec = recByIndex.has(m.index);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'bot-card'
      + (isSelected ? ' active' : '')
      + (isRec ? ' is-rec' : '')
      + (m.kind === 'legend' ? ' is-legend' : '')
      + (m.kind === 'engine' ? ' is-engine' : '');
    card.dataset.botIndex = String(m.index);
    card.dataset.botKind = m.kind;
    if (m.id) card.dataset.botId = m.id;
    card.setAttribute('role', 'listitem');
    card.setAttribute('aria-pressed', String(isSelected));
    let cardAria = `${m.name}, nível ${m.elo}, ${m.kind === 'bot' ? m.tierLabel : m.disclaimer}, ${m.style}`;
    let cardEloMarkup = `<span class="bot-face-elo">${m.elo}</span>`;
    if (m.kind === 'legend') {
      const originPart = m.countryLabel ? `${m.countryLabel}, ` : '';
      if (m.fide?.rating != null) {
        const periodLabel = m.fide.period ? ` (${m.fide.period})` : '';
        cardAria = `${m.name}, ${originPart}${m.fide.current ? "" : "pico "}FIDE clássico ${m.fide.rating}${periodLabel}, força simulada aproximada, ${m.style}`;
        cardEloMarkup = `<span class="bot-face-elo is-fide-tag" title="${m.fide.current ? "" : "Pico "}FIDE clássico do jogador${esc(periodLabel)} · força simulada aproximada">FIDE ${m.fide.rating}</span>`;
      } else if (m.fictional) {
        cardAria = `${m.name}, ${originPart}sem rating FIDE, nível estimado ${m.elo}, interpretação livre, ${m.style}`;
        cardEloMarkup = `<span class="bot-face-elo is-est-tag is-fictional-tag" title="Sem rating FIDE · interpretação livre · nível estimado ${m.elo}">Est. ${m.elo} · livre</span>`;
      } else {
        cardAria = `${m.name}, ${originPart}sem rating FIDE, nível estimado ${m.elo}, força simulada aproximada, ${m.style}`;
        cardEloMarkup = `<span class="bot-face-elo is-est-tag" title="Sem rating FIDE · nível estimado ${m.elo} · força simulada aproximada">Est. ${m.elo}</span>`;
      }
    }
    card.setAttribute('aria-label', cardAria);
    card.innerHTML = `
      <span class="bot-face-frame">
        ${botAvatarSvg(m.index, bots)}
        ${isRec ? '<span class="bot-rec-dot" title="Recomendado para o seu nível" aria-hidden="true">★</span>' : ''}
      </span>
      <span class="bot-face-name">${esc(m.name)}</span>
      ${cardEloMarkup}
    `;
    card.onclick = () => selectBot(m.index, false);
    card.ondblclick = () => playSelected(m.index);
    return card;
  }

  function appendSection({ groupKey, title, rangeText, groupBots, extraClass = '' }) {
    if (!groupBots.length) return;
    const section = document.createElement('section');
    section.className = 'bot-tier-group' + (extraClass ? ' ' + extraClass : '');
    section.dataset.tierGroup = groupKey;

    const head = document.createElement('div');
    head.className = 'bot-tier-head';
    head.innerHTML = `
      <span class="bot-tier-title">${esc(title)}</span>
      <span class="bot-tier-meta">
        <span class="bot-tier-range">${esc(rangeText)}</span>
        <span class="bot-tier-count">${groupBots.length}</span>
      </span>
    `;

    const row = document.createElement('div');
    row.className = 'bot-tier-row';
    row.setAttribute('role', 'list');

    for (const m of groupBots) {
      row.append(buildCard(m));
    }

    section.append(head, row);
    gridEl.append(section);
  }

  function renderGrid() {
    const q = normalize(query);
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const filtered = metas.filter(m => {
      if (activeTier !== 'all' && m.tier !== activeTier) return false;
      if (activeEngine !== 'all' && m.filterKey !== activeEngine) return false;
      if (!tokens.length) return true;
      const hay = normalize([
        m.name,
        m.id,
        m.elo,
        m.engine,
        m.style,
        m.tierLabel,
        m.archetype,
        m.kindLabel,
        m.kind === 'legend' ? 'mestres lenda lendas' : '',
        m.kind === 'engine' ? 'motores motor ia engine' : '',
        m.country,
        m.countryLabel,
        m.disclaimer,
        m.fide?.rating ?? '',
        m.fide?.period ?? '',
        m.trainTip ?? '',
        m.personality,
        m.aliases.join(' ')
      ].join(' '));
      return tokens.every(t => hay.includes(t));
    });

    countEl.textContent = filtered.length === metas.length
      ? `${metas.length} perfis`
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
        .filter(m => m.kind === 'bot' && m.tier === tier.id)
        .sort((a, b) => a.elo - b.elo || a.index - b.index);
      if (!groupBots.length) continue;

      const minElo = groupBots[0].elo;
      const maxElo = groupBots[groupBots.length - 1].elo;
      const rangeText = minElo === maxElo ? String(minElo) : `${minElo}–${maxElo}`;
      appendSection({ groupKey: tier.id, title: tier.label, rangeText, groupBots });
    }

    const legendBots = filtered
      .filter(m => m.kind === 'legend')
      .sort((a, b) => a.index - b.index);
    appendSection({
      groupKey: 'mestres',
      title: 'Mestres',
      rangeText: 'Força simulada aproximada',
      groupBots: legendBots,
      extraClass: 'is-legend-group'
    });

    const engineBots = filtered
      .filter(m => m.kind === 'engine')
      .sort((a, b) => a.index - b.index);
    appendSection({
      groupKey: 'motores',
      title: 'Motores',
      rangeText: 'Offline · nível estimado',
      groupBots: engineBots,
      extraClass: 'is-engine-group'
    });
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
