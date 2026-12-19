// Estudo de Réti: https://en.wikipedia.org/wiki/R%C3%A9ti_endgame_study
// Posição de Philidor: https://www.chessage.com/books/philidor-analysis/rook-and-pawn-vs-rook
export const courses = [
  {
    "id": "fundamentos",
    "title": "Fundamentos da abertura",
    "description": "Pratique o controle do centro, o desenvolvimento e a segurança do rei.",
    "source": "José Raúl Capablanca · Chess Fundamentals",
    "sourceUrl": "https://www.gutenberg.org/ebooks/33870",
    "lessons": [
      {
        "title": "Dois caminhos para as peças",
        "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        "line": [
          "e2e4"
        ],
        "intro": "Avance um peão dois passos para abrir caminho para a dama e o bispo de f1.",
        "hint": "Procure o peão que bloqueia as duas diagonais.",
        "explanation": "O avanço a e4 controla d5 e f5. A dama ganha acesso a h5 e o bispo a c4."
      },
      {
        "title": "Desenvolver com ameaça",
        "fen": "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
        "line": [
          "g1f3"
        ],
        "intro": "Desenvolva um cavalo que ataque o peão preto de e5.",
        "hint": "Imagine as casas atacadas pelo cavalo depois que ele sair da primeira fileira.",
        "explanation": "O cavalo em f3 ataca e5 e libera uma das casas entre o rei e a torre para o roque curto."
      },
      {
        "title": "Pressionar f7",
        "fen": "rn1qkbnr/ppp2ppp/8/4p3/4P3/5Q2/PPP2PPP/RNB1KB1R w KQkq - 0 6",
        "line": [
          "f1c4"
        ],
        "intro": "Desenvolva um bispo para somar seu ataque ao da dama sobre f7.",
        "hint": "Siga a diagonal que passa por f7 e permanece livre até o bispo chegar.",
        "explanation": "Em c4, o bispo se junta à dama de f3 no ataque a f7, que tem apenas o rei preto como defensor."
      },
      {
        "title": "Roque curto",
        "fen": "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
        "line": [
          "e1g1"
        ],
        "intro": "Faça o roque curto para proteger o rei.",
        "hint": "Mova o rei duas casas em direção à torre do lado do rei.",
        "explanation": "O rei vai para g1 e a torre chega a f1. Ambos saem da posição inicial no mesmo lance."
      }
    ]
  },
  {
    "id": "tatica",
    "title": "Tática na Partida da Ópera",
    "description": "Siga quatro momentos da partida de Morphy para aprender a abrir linhas e coordenar peças.",
    "source": "Paul Morphy · Partida da Ópera (1858)",
    "sourceUrl": "https://lichess.org/study/xAo78qLb/truC6WoM",
    "lessons": [
      {
        "title": "Atrair o peão para abrir a diagonal",
        "fen": "rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10",
        "line": [
          "c3b5",
          "c6b5",
          "c4b5"
        ],
        "intro": "Capture com o cavalo de modo a atrair o peão de c6. Depois, dê xeque com o bispo.",
        "hint": "O peão de c6 só pode recapturar numa das casas que o cavalo alcança.",
        "explanation": "Quando c6 captura em b5, o bispo retoma em b5 com xeque. Na partida, o cavalo preto bloqueou em d7 e ficou cravado."
      },
      {
        "title": "Atacar pela coluna d",
        "fen": "3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13",
        "line": [
          "d1d7",
          "d8d7",
          "h1d1"
        ],
        "intro": "Capture o cavalo cravado com a torre. Se a torre preta recapturar, traga sua outra torre para a mesma coluna.",
        "hint": "O caminho entre as duas torres brancas ficará livre após a troca.",
        "explanation": "A primeira torre toma em d7. Depois da recaptura preta, Morphy traz a outra torre a d1 e volta a pressionar d7."
      },
      {
        "title": "Captura com xeque",
        "fen": "4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 2 15",
        "line": [
          "b5d7"
        ],
        "intro": "Capture a torre preta com um bispo e dê xeque no mesmo lance.",
        "hint": "A torre preta está entre o rei e um dos bispos brancos.",
        "explanation": "O bispo captura em d7 com xeque. Após a recaptura do cavalo na partida, o caminho da dama até b8 fica livre."
      },
      {
        "title": "Desviar o cavalo para dar mate",
        "fen": "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16",
        "line": [
          "b3b8",
          "d7b8",
          "d1d8"
        ],
        "intro": "Ofereça a dama com xeque. Quando o cavalo a capturar, dê mate com a torre.",
        "hint": "O cavalo é a última peça preta que bloqueia a coluna d.",
        "explanation": "A dama vai a b8 e atrai o cavalo para fora da coluna. A torre chega a d8 com mate, protegida pelo bispo de g5."
      }
    ]
  },
  {
    "id": "finais",
    "title": "Finais essenciais",
    "description": "Promova um peão, dê mate com dama e procure o empate nos estudos de Réti e Philidor. A sequência inclui posições adaptadas.",
    "source": "Capablanca, Réti e Philidor · posições de estudo",
    "sourceUrl": "https://www.gutenberg.org/ebooks/33870",
    "lessons": [
      {
        "title": "Promover com xeque",
        "fen": "k7/4P3/4K3/8/8/8/8/8 w - - 0 1",
        "line": [
          "e7e8q"
        ],
        "intro": "Promova seu peão a dama e dê xeque no mesmo lance.",
        "hint": "Olhe para a fileira onde está o rei preto.",
        "explanation": "A dama nasce em e8 e dá xeque pela oitava fileira."
      },
      {
        "title": "Mate com dama protegida",
        "fen": "k7/8/1KQ5/8/8/8/8/8 w - - 0 1",
        "line": [
          "c6b7"
        ],
        "intro": "Dê mate com a dama ao lado do rei preto, protegida pelo seu próprio rei.",
        "hint": "Procure a casa vizinha do rei preto que seu rei também ataca.",
        "explanation": "A dama em b7 cobre todas as fugas e recebe a proteção do rei em b6."
      },
      {
        "title": "A diagonal de Réti",
        "fen": "7K/8/k1P5/7p/8/8/8/8 w - - 0 1",
        "line": [
          "h8g7",
          "h5h4",
          "g7f6",
          "a6b6",
          "f6e5"
        ],
        "intro": "Encontre o caminho do rei branco que mantém duas chances de empate, deter o peão rival e apoiar o próprio peão.",
        "hint": "Um passo na diagonal aproxima o rei das duas alas ao mesmo tempo.",
        "explanation": "O rei alcança e5 pela diagonal. Se as pretas tomarem em c6, o rei vai a f4 para deter o peão preto. Se avançarem a h3, o rei vai a d6 e ampara a promoção branca."
      },
      {
        "title": "Xeques por trás à maneira de Philidor",
        "fen": "4k3/7R/r3P3/5K2/8/8/8/8 b - - 0 1",
        "line": [
          "a6a1",
          "f5f6",
          "a1f1"
        ],
        "intro": "De pretas, recue a torre em sua coluna até a primeira fileira. Quando o rei branco avançar, dê xeque por trás.",
        "hint": "Com o peão branco em e6, seu rei perdeu o abrigo que teria com o peão em e5.",
        "explanation": "A torre vai a a1 e, após o rei ir a f6, dá xeque em f1. O rei branco precisa responder ao xeque e pode ter de abandonar o peão."
      }
    ]
  }
];
