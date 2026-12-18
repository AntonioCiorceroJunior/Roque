// Perfis de Mestres (simulações de estilo) e Motores offline do Roque 3.6
// Formato compatível com BASE_BOTS/rivals:
// [nome, eloInterno, skill, depth, randomChance(0), style(0..4), temperature(1), details]
// Os valores de base só são usados na ausência de uma referência oficial.

import records from './fide.json' with {type:'json'};
const profiles = [
  [
    'Bobby Fischer', 2280, 18, 12, 0, 1, 1,
    {
      id: 'fischer',
      kind: 'legend',
      country: 'US',
      countryLabel: 'EUA',
      monogram: 'BF',
      piece: 'knight',
      palette: ['#1d3557', '#0f2036', '#e63946'],
      description: 'Perfil inspirado no estilo direto, combativo e preciso do campeão mundial norte-americano.',
      aliases: ['Bob Fisher', 'Robert Fischer', 'Robert James Fischer', 'Fischer', 'Fisher', 'americano', 'Estados Unidos', 'EUA', 'campeão mundial', 'clássico']
    }
  ],
  [
    'Magnus Carlsen', 2320, 19, 12, 0, 0, 1,
    {
      id: 'carlsen',
      kind: 'legend',
      country: 'NO',
      countryLabel: 'Noruega',
      monogram: 'MC',
      piece: 'king',
      palette: ['#1b2d45', '#101d2e', '#e05263'],
      description: 'Perfil inspirado no jogo universal, prático e técnico em finais do grande mestre norueguês.',
      aliases: ['Carlsen', 'Magnus', 'norueguês', 'Noruega', 'campeão mundial', 'universal', 'finais']
    }
  ],
  [
    'Hikaru Nakamura', 2260, 18, 12, 0, 1, 1,
    {
      id: 'nakamura',
      kind: 'legend',
      country: 'US',
      countryLabel: 'EUA',
      monogram: 'HN',
      piece: 'queen',
      palette: ['#2b2d42', '#171926', '#f4a261'],
      description: 'Perfil inspirado no jogo dinâmico, veloz e recurso tático constante em complicações.',
      aliases: ['Nakamura', 'Hikaru', 'Naka', 'GMHikaru', 'americano', 'Estados Unidos', 'EUA', 'blitz']
    }
  ],
  [
    'Ding Liren', 2250, 17, 12, 0, 3, 1,
    {
      id: 'ding',
      kind: 'legend',
      country: 'CN',
      countryLabel: 'China',
      monogram: 'DL',
      piece: 'rook',
      palette: ['#6b1d24', '#3f1015', '#f2c14e'],
      description: 'Perfil inspirado na solidez posicional, defesa resiliente e controle do centro.',
      aliases: ['Jing Liren', 'Ding', 'Liren', 'chinês', 'China', 'campeão mundial', 'posicional']
    }
  ],
  [
    'Alireza Firouzja', 2240, 17, 12, 0, 1, 1,
    {
      id: 'firouzja',
      kind: 'legend',
      country: 'FR',
      countryLabel: 'França',
      monogram: 'AF',
      piece: 'bishop',
      palette: ['#1e3a5f', '#12243d', '#60a5fa'],
      description: 'Perfil inspirado no estilo criativo, arrojado e ofensivo do grande mestre franco-iraniano.',
      aliases: ['Firouzja', 'Alireza', 'francês', 'França', 'franco-iraniano', 'iraniano', 'Irã', 'agressivo']
    }
  ],
  [
    'Maxime Vachier-Lagrave', 2210, 16, 11, 0, 2, 1,
    {
      id: 'mvl',
      kind: 'legend',
      country: 'FR',
      countryLabel: 'França',
      monogram: 'MVL',
      piece: 'knight',
      palette: ['#243b6b', '#162442', '#ef4444'],
      description: 'Perfil inspirado no cálculo concreto, linhas agudas e contra-ataque dinâmico.',
      aliases: ['MVL', 'Maxime', 'Vachier-Lagrave', 'Vachier Lagrave', 'Lagrave', 'francês', 'França', 'Najdorf', 'Grünfeld']
    }
  ],
  [
    'Garry Kasparov', 2300, 19, 12, 0, 1, 1,
    {
      id: 'kasparov',
      kind: 'legend',
      country: 'RU',
      countryLabel: 'Rússia',
      monogram: 'GK',
      piece: 'queen',
      palette: ['#5c1a1b', '#330e10', '#f59e0b'],
      description: 'Perfil inspirado na iniciativa intensa, energia dinâmica e pressão direta sobre o rei.',
      aliases: ['Kasparov', 'Garry', 'Gary Kasparov', 'Garri Kasparov', 'russo', 'Rússia', 'soviético', 'campeão mundial', 'ataque']
    }
  ],
  [
    'Anatoly Karpov', 2270, 18, 12, 0, 3, 1,
    {
      id: 'karpov',
      kind: 'legend',
      country: 'RU',
      countryLabel: 'Rússia',
      monogram: 'AK',
      piece: 'bishop',
      palette: ['#1f3b4d', '#122531', '#7dd3fc'],
      description: 'Perfil inspirado na profilaxia, domínio de espaço e pressão posicional contínua.',
      aliases: ['Karpov', 'Anatoly', 'Anatoli Karpov', 'russo', 'Rússia', 'soviético', 'campeão mundial', 'profilaxia', 'posicional']
    }
  ],
  [
    'Mikhail Tal', 2230, 17, 11, 0, 1, 1,
    {
      id: 'tal',
      kind: 'legend',
      country: 'LV',
      countryLabel: 'Letônia',
      monogram: 'MT',
      piece: 'knight',
      palette: ['#63172b', '#380c18', '#fb923c'],
      description: 'Perfil inspirado em combinações ousadas, iniciativa tática e ataque constante.',
      aliases: ['Tal', 'Mikhail', 'Misha', 'Mago de Riga', 'letão', 'Letônia', 'soviético', 'campeão mundial', 'sacrifício']
    }
  ],
  [
    'Vladimir Kramnik', 2240, 17, 12, 0, 3, 1,
    {
      id: 'kramnik',
      kind: 'legend',
      country: 'RU',
      countryLabel: 'Rússia',
      monogram: 'VK',
      piece: 'rook',
      palette: ['#2c3e50', '#1a2530', '#94a3b8'],
      description: 'Perfil inspirado em estruturas sólidas, controle central e clareza estratégica.',
      aliases: ['Kramnik', 'Vladimir', 'russo', 'Rússia', 'campeão mundial', 'Berlim', 'sólido']
    }
  ],
  [
    'Ian Nepomniachtchi', 2220, 17, 11, 0, 1, 1,
    {
      id: 'nepo',
      kind: 'legend',
      country: 'RU',
      countryLabel: 'Rússia',
      monogram: 'IN',
      piece: 'queen',
      palette: ['#3b2454', '#221433', '#c084fc'],
      description: 'Perfil inspirado no ritmo ágil, jogo intuitivo e pressão tática em posições abertas.',
      aliases: ['Nepo', 'Ian', 'Nepomniachtchi', 'Nepomniachi', 'russo', 'Rússia', 'desafiante']
    }
  ],
  [
    'Viswanathan Anand', 2260, 18, 12, 0, 0, 1,
    {
      id: 'anand',
      kind: 'legend',
      country: 'IN',
      countryLabel: 'Índia',
      monogram: 'VA',
      piece: 'king',
      palette: ['#7c3a13', '#471f09', '#fbbf24'],
      description: 'Perfil inspirado na visão tática rápida, versatilidade e harmonia clássica.',
      aliases: ['Anand', 'Vishy', 'Vishy Anand', 'Viswanathan', 'indiano', 'Índia', 'Tigre de Madras', 'campeão mundial']
    }
  ],
  [
    'Gukesh Dommaraju', 2250, 18, 12, 0, 3, 1,
    {
      id: 'gukesh',
      kind: 'legend',
      country: 'IN',
      countryLabel: 'Índia',
      monogram: 'GD',
      piece: 'king',
      palette: ['#184e4a', '#0d2e2c', '#f59e0b'],
      description: 'Perfil inspirado no cálculo concreto, calma em posições tensas e ambição estratégica.',
      aliases: ['Gukesh', 'D Gukesh', 'Gukesh D', 'Dommaraju', 'indiano', 'Índia', 'campeão mundial']
    }
  ],
  [
    'Rameshbabu Praggnanandhaa', 2200, 16, 11, 0, 4, 1,
    {
      id: 'prag',
      kind: 'legend',
      country: 'IN',
      countryLabel: 'Índia',
      monogram: 'RP',
      piece: 'bishop',
      palette: ['#1c4d3a', '#0f2e22', '#34d399'],
      description: 'Perfil inspirado no desenvolvimento limpo, precisão técnica e maturidade posicional.',
      aliases: ['Pragg', 'Prag', 'Praggnanandhaa', 'R Praggnanandhaa', 'Pragnanandhaa', 'indiano', 'Índia']
    }
  ],
  [
    'Arjun Erigaisi', 2220, 17, 11, 0, 2, 1,
    {
      id: 'arjun',
      kind: 'legend',
      country: 'IN',
      countryLabel: 'Índia',
      monogram: 'AE',
      piece: 'rook',
      palette: ['#5b2c1d', '#33170e', '#f97316'],
      description: 'Perfil inspirado no jogo combativo, trocas agudas e busca constante por desequilíbrio.',
      aliases: ['Arjun', 'Erigaisi', 'indiano', 'Índia', 'combativo']
    }
  ],
  [
    'Faustino Oro', 2020, 14, 10, 0, 4, 1,
    {
      id: 'oro',
      kind: 'legend',
      country: 'AR',
      countryLabel: 'Argentina',
      monogram: 'FO',
      piece: 'pawn',
      palette: ['#1d4f7a', '#11304b', '#38bdf8'],
      description: 'Perfil inspirado na desenvoltura tática e energia criativa do jovem prodígio argentino.',
      aliases: ['Faustino', 'Oro', 'Fausti', 'argentino', 'Argentina', 'prodígio']
    }
  ],
  [
    'Luis Paulo Supi', 2120, 15, 11, 0, 2, 1,
    {
      id: 'supi',
      kind: 'legend',
      country: 'BR',
      countryLabel: 'Brasil',
      monogram: 'LS',
      piece: 'queen',
      palette: ['#14532d', '#0b301a', '#facc15'],
      description: 'Perfil inspirado na criatividade tática, cálculo incisivo e jogo dinâmico do grande mestre brasileiro.',
      aliases: ['Supi', 'Luis Supi', 'Luís Paulo Supi', 'GM Supi', 'brasileiro', 'Brasil', 'BR']
    }
  ],
  [
    'Krikor Mekhitarian', 2080, 15, 10, 0, 4, 1,
    {
      id: 'krikor',
      kind: 'legend',
      country: 'BR',
      countryLabel: 'Brasil',
      monogram: 'KM',
      piece: 'knight',
      palette: ['#164e63', '#0c2d3b', '#facc15'],
      description: 'Perfil inspirado no desenvolvimento estruturado, clareza estratégica e tática do grande mestre brasileiro.',
      aliases: ['Krikor', 'Mekhitarian', 'GM Krikor', 'Krikor Sevag', 'brasileiro', 'Brasil', 'BR']
    }
  ],
  [
    'José Raúl Capablanca', 2740, 20, 16, 0, 0, 1,
    {
      id: 'capablanca',
      kind: 'legend',
      country: 'CU',
      countryLabel: 'Cuba',
      monogram: 'JC',
      piece: 'rook',
      palette: ['#3d2c2e', '#24191b', '#e2b872'],
      description: 'Perfil inspirado na simplicidade cristalina, economia de lances e técnica de finais.',
      aliases: ['Capablanca', 'Capa', 'Jose Raul Capablanca', 'cubano', 'Cuba', 'campeão mundial', 'finais', 'clássico']
    }
  ],
  [
    'Judit Polgár', 2210, 16, 11, 0, 1, 1,
    {
      id: 'polgar',
      kind: 'legend',
      country: 'HU',
      countryLabel: 'Hungria',
      monogram: 'JP',
      piece: 'queen',
      palette: ['#6b1d3a', '#3d1021', '#f472b6'],
      description: 'Perfil inspirado no jogo corajoso, iniciativa constante e combinações incisivas.',
      aliases: ['Polgar', 'Judit', 'Judith Polgar', 'húngara', 'húngaro', 'Hungria', 'ataque']
    }
  ],
  [
    'Paul Morphy', 2700, 20, 16, 0, 4, 1,
    {
      id: 'morphy',
      kind: 'legend',
      country: 'US',
      countryLabel: 'EUA',
      monogram: 'PM',
      piece: 'bishop',
      palette: ['#4a3525', '#2b1e14', '#d4a373'],
      description: 'Perfil inspirado no desenvolvimento rápido das peças, abertura de linhas e ataque clássico.',
      aliases: ['Morphy', 'Paul', 'americano', 'Estados Unidos', 'EUA', 'romântico', 'clássico']
    }
  ],
  [
    'Napoleão Bonaparte', 960, 4, 6, 0, 1, 1,
    {
      id: 'napoleon',
      kind: 'legend',
      country: 'FR',
      countryLabel: 'França',
      monogram: 'NB',
      piece: 'pawn',
      palette: ['#283655', '#172033', '#eab308'],
      fictional: true,
      description: 'Interpretação livre e fictícia em faixa casual, inspirada em partidas históricas atribuídas ao general francês.',
      aliases: ['Napoleao', 'Napoleon', 'Bonaparte', 'imperador', 'general', 'francês', 'França', 'fictício', 'casual', 'interpretação livre']
    }
  ],
  [
    'Nodirbek Abdusattorov', 2210, 16, 11, 0, 2, 1,
    {
      id: 'abdusattorov',
      kind: 'legend',
      country: 'UZ',
      countryLabel: 'Uzbequistão',
      monogram: 'NA',
      piece: 'knight',
      palette: ['#0f4c5c', '#082c36', '#2dd4bf'],
      description: 'Perfil inspirado na combatividade moderna, trocas dinâmicas e precisão sob pressão.',
      aliases: ['Nodirbek', 'Abdusattorov', 'Abdu', 'uzbeque', 'Uzbequistão']
    }
  ],
  [
    'Vincent Keymer', 2180, 16, 11, 0, 3, 1,
    {
      id: 'keymer',
      kind: 'legend',
      country: 'DE',
      countryLabel: 'Alemanha',
      monogram: 'VK',
      piece: 'rook',
      palette: ['#333642', '#1d1f26', '#eab308'],
      description: 'Perfil inspirado na disciplina posicional, cálculo metódico e domínio central.',
      aliases: ['Keymer', 'Vincent', 'alemão', 'Alemanha']
    }
  ],
  [
    'Fabiano Caruana', 2290, 18, 12, 0, 3, 1,
    {
      id: 'caruana',
      kind: 'legend',
      country: 'US',
      countryLabel: 'EUA',
      monogram: 'FC',
      piece: 'bishop',
      palette: ['#1e3a5c', '#112238', '#38bdf8'],
      description: 'Perfil inspirado na preparação profunda, cálculo concreto e rigor estratégico.',
      aliases: ['Caruana', 'Fabi', 'Fabiano', 'americano', 'italiano', 'Estados Unidos', 'EUA', 'Itália']
    }
  ],
  [
    'Étienne Bacrot', 2140, 15, 11, 0, 0, 1,
    {
      id: 'bacrot',
      kind: 'legend',
      country: 'FR',
      countryLabel: 'França',
      monogram: 'EB',
      piece: 'king',
      palette: ['#2a3b4c', '#18232e', '#60a5fa'],
      description: 'Perfil inspirado na solidez clássica, equilíbrio posicional e experiência em torneios.',
      aliases: ['Etienne', 'Bacrot', 'Étienne', 'francês', 'França']
    }
  ],
  [
    'Stockfish 17.1 Lite', 2600, 20, 13, 0, 0, 1,
    {
      id: 'stockfish',
      kind: 'engine',
      engine: 'stockfish',
      country: '',
      countryLabel: '',
      monogram: 'SF',
      piece: 'engine-sf',
      palette: ['#132a2e', '#0a181b', '#4fd1c5'],
      description: 'Motor local Stockfish 17.1 Lite em modo direto, voltado a cálculo objetivo e alta precisão offline.',
      aliases: ['Stockfish', 'SF', 'Stockfish 17', 'Stockfish 17.1', 'motor', 'motores', 'IA', 'engine', 'máquina', 'força máxima']
    }
  ],
  [
    'Maia-3', 2200, 16, 11, 0, 0, 1,
    {
      id: 'maia',
      kind: 'engine',
      engine: 'maia',
      country: '',
      countryLabel: '',
      monogram: 'M3',
      piece: 'engine-maia',
      palette: ['#281d3d', '#161024', '#f6ad55'],
      description: 'Rede neural local Maia-3 em nível alto, treinada para escolhas naturais semelhantes às humanas.',
      aliases: ['Maia', 'Maia 3', 'Maia-3', 'Maia3', 'rede neural', 'neural', 'motor', 'motores', 'IA', 'engine', 'humano']
    }
  ]
];

export const LEGENDS = profiles.map(profile => {
  const details = profile[7];
  if (details.kind !== 'legend') return profile;
  const fide = records[details.id];
  const elo = fide.rating ?? profile[1];
  const depth = fide.rating ? Math.round(12 + (elo - 2450) / 100) : profile[3];
  return [profile[0], elo, profile[2], depth, ...profile.slice(4, 7), { ...details, fide }];
});

import { applyRatings } from './duel-ratings.mjs';
applyRatings(LEGENDS);
