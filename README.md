# ♞ Roque

> [!IMPORTANT]
> **Leitura obrigatória antes de começar ou retomar o desenvolvimento**
>
> [Visão do Roque, comparação com o Chess.com Diamond e plano de evolução](docs/visao-e-roadmap.md)
>
> Veja o que já funciona, os diferenciais que queremos preservar e as propostas para as versões 4.0 a 4.8.

**Xadrez em português para jogar, rever a partida e treinar os próprios erros.** Jogue contra bots sem internet ou convide alguém da mesma rede para uma partida pelo navegador. Não é preciso criar conta.

[Como instalar](#instalar) · [Primeira partida](#jogar) · [Jogar com amigos](#amigos) · [Análise](#analise) · [História](#historia) · [Arquitetura](#arquitetura) · [Onde paramos](#retomada)

![Roque 2.2 com o tabuleiro inicial, a adversária Luna e os controles de partida](docs/img/partida.png)

| Estado do projeto | O que você encontra |
|---|---|
| `3.9.1` · em desenvolvimento | O Duelo ajusta a espera à dificuldade do lance e ao tempo restante no relógio. |
| [Roque 3.9.0](https://github.com/AntonioCiorceroJunior/Roque/releases/tag/v3.9.0) · download disponível | 377 mestres com retratos, lista FIDE mensal, torneios personalizados, exploração ao vivo e reflexão com base em tempos observados. |
| `3.8.0` | Circuito de torneios e análise de variantes durante duelos ao vivo. |
| `3.7.0` | Duelo de mestres offline com repertórios individuais, acompanhamento lance a lance e exportação PGN. |
| `3.6.1` | Barra do Stockfish ao lado do tabuleiro contra bots e na revisão. Começa no meio, sem número. Desde o primeiro lance, valores positivos favorecem as brancas e negativos favorecem as pretas, em unidades de peão. |
| `3.6.0` | Revisão com exploração livre de posição e retorno à partida, professores com continuação jogável após a linha, novos perfis de mestres e Napoleão além dos 53 bots originais, opções diretas de Stockfish 17.1 Lite e Maia-3, e aberturas por contagens de partidas em `players-book.json` com fallback curado em `style-book.mjs`. |
| `3.5.0` | Painel offline de **Estatísticas** pessoais (`#insights`, acessível pela barra lateral e pelo cartão de perfil no **Início**), baseado nos dados salvos no perfil local (`localStorage`). |
| `3.3.0` | Nova galeria com retratos originais para os 53 bots e 4 professores, notação didática em 3 modos e tema claro **Névoa** reequilibrado (cinza claro/pérola neutro, cartões brancos, barra lateral cinza grafite, tipografia antracite, detalhes bronze sutis e botões azul petróleo) no desktop e no portal web, preservando o tema **Escuro** alternativo e as cores do tabuleiro e das peças. |
| `3.2.0` | Navegação 940×720 aprimorada sem rolagem indevida, botão **Internet** (portal web separado no navegador padrão via IPC seguro), botão **Professores** (`mentor.mjs`), avatares variados com falas contextuais dos bots, explicação de iniciante e ponte ao professor na revisão, e Academia com trilhas guiadas. |
| `3.1.0` | Visual unificado, galeria interativa de bots com avatares locais, roteiro diário personalizado, dicas didáticas e conexão pós-jogo. |
| Plataformas | macOS com Apple Silicon testado. Pacote Windows x64 gerado e conferido, ainda sem teste de execução no Windows. |
| Internet | O jogo local funciona sem conexão. A atualização da lista FIDE usa internet. Partidas pela rede local usam **Amigos LAN**; o modo **Internet** abre o portal web separado (`npm run online` em `http://127.0.0.1:8787` ou servidor HTTPS do anfitrião via `ROQUE_ONLINE_URL`) no navegador padrão. |

## Por que o Roque existe?

O projeto nasceu de uma conversa entre pessoas que gostam de xadrez e ainda estão aprendendo. A ideia inicial era ter, no Mac e no Windows, um lugar para jogar contra adversários de vários níveis e estudar sem depender de uma assinatura. Depois surgiu a vontade de reunir irmãos e amigos do Discord na mesma mesa.

A principal referência foi a experiência de jogar e revisar partidas do Chess.com Diamond. A pergunta que orienta o Roque é simples. **Depois de perder, consigo descobrir onde errei, entender a ameaça e tentar de novo?** Por isso a revisão mostra uma alternativa por vez, mantém o tabuleiro à vista e permite transformar uma posição da própria partida em exercício.

O Roque é um projeto independente. Os bots, as classificações e as estimativas seguem critérios próprios. Não há vínculo com o Chess.com nem equivalência garantida entre as pontuações.

<a name="instalar"></a>
## Instalar e abrir

**[Baixar para Mac com Apple Silicon](https://github.com/AntonioCiorceroJunior/Roque/releases/download/v3.9.0/Roque-3.9-macOS-arm64.zip)** · **[Baixar para Windows x64](https://github.com/AntonioCiorceroJunior/Roque/releases/download/v3.9.0/Roque-3.9-Windows-x64.zip)**

Para executar a partir do código da branch `main`, use Git, Node.js e npm. O ambiente testado usou Node.js 22.23.5 em um Mac com Apple Silicon.

```sh
npm ci
npm start
```

Execute os comandos na raiz do repositório.

A primeira instalação precisa de internet para baixar dependências e o Electron. Com os arquivos instalados, bots, revisão e exercícios funcionam localmente. **As explicações usam o Stockfish local.** Nenhuma chave de API é necessária para jogar.

Se você já recebeu um pacote pronto, abra `Roque.app` no Mac. No Windows, extraia a pasta inteira e abra `Roque.exe` mantendo os arquivos auxiliares ao lado dele. Os pacotes locais não têm assinatura comercial.

<a name="jogar"></a>
## Primeira partida

Na tela **Início** (ou na galeria de adversários), escolha o retrato de um bot, ajuste sua cor e o tempo de partida e confirme em **Jogar com [nome]**. No tabuleiro, use **Trocar bot** para mudar de adversário; se voltar ao **Início**, **Continuar com [nome]** retoma o jogo apenas enquanto o aplicativo permanecer aberto (fechar o app não salva a partida em andamento).

1. Em **Jogar**, escolha **Pingo** para começar ou **Luna** para um desafio um pouco maior.
2. Selecione **Brancas** e **Sem relógio**. Clique em **Nova partida**. Também há controles de 1, 3, 5, 10 e 15 minutos por jogador.
3. Clique na peça e no destino ou arraste a peça. Experimente levar o peão de e2 para e4 e observe o nome da abertura.
4. Use **Dica** se travar. **Voltar** desfaz a sequência até chegar à sua vez. **Explicar lance** mostra uma sugestão do Stockfish e uma continuação possível. Pedir ajuda ativa o treino sem pontos.
5. Ao terminar uma partida contra bot, a revisão abre automaticamente. Para voltar a ela, use **Revisar partida** ou o histórico. Depois da análise, vá a **Maior erro** e experimente **Refazer este lance**.

Usar ajuda ou voltar uma jogada transforma a partida em **treino sem pontos**. O relógio continua correndo durante consultas. Iniciar outra partida após já ter jogado pede confirmação de desistência. O histórico guarda jogos encerrados. Fechar o aplicativo durante uma partida contra bot descarta o jogo em curso.

### Escolher um adversário

### Duelo de mestres

Em **Duelo**, escolha quem conduz cada cor. O exemplo inicial é Magnus Carlsen contra Luis Paulo Supi. O duelo usa um tabuleiro separado e não altera o rating nem o histórico pessoal. Baixe o PGN para guardar a partida simulada.

- **Mais frequentes** segue a resposta mais frequente do jogador naquela posição. O banco de aberturas cobre até os primeiros 18 meios-lances.
- **Mais fortes** compara as opções do repertório com Stockfish. Uma jogada calculada pode substituir a escolha histórica.
- **Variar por frequência** sorteia entre opções do repertório, dando mais peso às mais usadas.

A contagem indica quantas vezes o jogador fez aquele lance entre as respostas registradas na posição. A base do Supi usa 823 partidas do [BrasilBase](https://brasilbase.pro.br/jsupi.php). Com as pretas após `1.e4`, 195 de 205 respostas foram `…c5`. As jogadas dos dois lados vêm de partidas diferentes. Fora da base, o motor calcula a continuação com preferências de estilo.

**Reflexão natural** simula o tempo de decisão conforme a posição. Os tempos são estimativas do Roque. O relógio de cada lado corre durante a reflexão e o cálculo. O incremento é creditado após o lance. Pause para observar sem gastar tempo. O ritmo **Tempo real** inclui 90+30 e 120+30, com incremento desde o primeiro lance e sem segunda etapa. Em decisões críticas, o motor pode gastar mais tempo quando encontra uma única boa alternativa. Uma resposta legal obrigatória costuma ser rápida. A simulação ajusta o tempo de reflexão ao saldo, ao incremento e à fase da partida. Para ver só o tempo de cálculo, desative a reflexão antes de iniciar.

O Duelo abre a seleção de jogadores. Os 377 perfis têm imagem local. São 26 retratos anteriores, 247 fotos do Wikimedia Commons relacionadas por ID FIDE via Wikidata e 104 novas ilustrações de IA. As ilustrações são aproximações. Cada foto conserva sua licença. Consulte [autoria, fonte e licença de cada foto](portraits/credits.json) ou passe o ponteiro sobre o retrato. As miniaturas são redimensionadas e exibidas com recorte quadrado.

#### Tempos observados

O arquivo [duel-times.json](duel-times.json) reúne médias de relógio das [transmissões abertas do Lichess](https://database.lichess.org/#broadcasts) de dezembro de 2025 a novembro de 2026. A amostra aproveitou 493.031 tempos em 17.932 partidas. Para cada jogador, ritmo e posição com pelo menos duas observações, guarda o par de média em milissegundos e quantidade de registros. São 19.985 combinações em 328 perfis. A posição inclui lado a jogar, roque e captura en passant. O ritmo é agrupado pelo tempo inicial mais 40 incrementos, com cortes de 10 e 60 minutos.

O tempo é a diferença entre registros consecutivos do mesmo jogador mais o incremento. O primeiro usa o tempo inicial previsto. Há imprecisões de transmissão e arredondamento. O filtro descarta valores negativos, acima de 20 minutos ou 45% do tempo inicial, e primeiros lances acima de 60 segundos. O simulador mostra a média observada ou identifica a estimativa. Em tempo real, a espera simulada do primeiro lance de cada lado fica limitada a 2 segundos, e as sequências conhecidas até o quinto lance a 3,5 segundos. O cálculo do motor pode demorar mais. O apuro, as decisões críticas e o multiplicador de velocidade também influenciam a simulação.

#### Circuito e repertórios

Em **Escolher mestres**, procure por nome, país ou torneio entre os 377 perfis. Em **Torneio**, marque de dois a oito jogadores. Cada par joga uma partida. A vitória vale um ponto, o empate vale meio. Consulte o placar ao fim de cada partida e avance para a próxima. Reiniciar encerra a competição. O torneio fica em memória.

O recorte inclui Candidatos e Candidatas, Tata Steel Masters e Challengers, Norway Chess aberto e feminino e a etapa clássica do Grand Chess Tour na Romênia em 2026. Inclui também Grand Swiss e Copas do Mundo de 2025, abertos e femininos. Na Copa aberta, 203 de 206 inscritos tiveram lances próprios registrados. A Olimpíada de 2026 complementa as amostras e tem cobertura parcial. Dados de abertura compilados a partir dos PGNs do [TWIC](https://theweekinchess.com/chessnews/events), da [Olimpíada](https://theweekinchess.com/chessnews/events/46th-world-chess-olympiad-2026) e do [PGN Mentor](https://www.pgnmentor.com/files.html).

Clique no nome do jogador junto ao tabuleiro para consultar o **repertório**. O painel mostra até três primeiras escolhas com as brancas e as respostas de pretas a quatro aberturas. São frequências da amostra disponível. Em 40 dos novos perfis há somente duas partidas. Quando a posição sai da base, o motor continua o jogo. Os dados ficam locais em `duel-roster.json` e `duel-book.json`. Use `FULL_BOOK_TEST=1 node duel-book-test.cjs` para validar cada posição e lance.

#### Testar uma ideia durante o duelo

Arraste uma peça no tabuleiro ao vivo para abrir uma cópia da posição com seu lance. Clique em **Explorar** para jogar pelos dois lados ou clique num lance da notação para começar de uma posição anterior. **Reiniciar linha** restaura a posição escolhida. **Voltar ao vivo** ou **Esc** descarta a simulação e mostra o duelo atualizado. Os relógios continuam correndo em segundo plano. Para voltar ao mesmo instante, pause antes de explorar. As variantes de estudo ficam fora do PGN da partida.

### Galeria

A galeria offline mantém os **53 bots originais** (5 com Stockfish e 48 com Maia-3, com preferências e níveis de variação diferentes; os perfis iniciais também podem escolher lances aleatórios) e acrescenta **perfis de mestres**, **Napoleão** e opções diretas de **Stockfish 17.1 Lite** e **Maia-3**.

Clique em **Galeria** (ou no avatar do adversário) para abrir a galeria interativa com avatares locais e 26 retratos ilustrados gerados com IA, busca por nome/estilo/motor/rating, filtros e recomendações calculadas para o seu rating (**Treino tranquilo**, **Na sua faixa** e **Desafio leve**). A seleção fica sincronizada com o seletor rápido da tela de jogo.

| Adversário | Rating interno | Perfil |
|---|---:|---|
| Pingo | 400 | Primeiros passos |
| Luna | 800 | Casual |
| Bento | 1.200 | Intermediário |
| Iara | 1.600 | Avançado |
| Atlas | 2.100 | Especialista |

O Stockfish 17.1 Lite procura lances fortes. O Maia-3 estima quais lances uma pessoa escolheria a partir da posição, das jogadas recentes e dos níveis dos dois jogadores. Nos perfis originais do Maia-3, o Roque ajusta essas probabilidades de acordo com o estilo do perfil, como buscar xeques, capturar, disputar o centro ou desenvolver as peças.

O Roque consulta a [lista clássica mensal da FIDE](https://ratings.fide.com/download_lists.phtml) ao abrir, ao recuperar a conexão e a cada hora em repouso. O cache local vale 12 horas. Offline, usa a última lista disponível ou a cópia de dezembro de 2026. O número de ordem é calculado entre os ativos por rating, com empates na ordem do arquivo. O rating oficial muda a cada lista publicada. A atividade de um torneio em andamento não altera o rating no aplicativo.

Para aposentados e históricos, o [arquivo de picos](fide.json) preserva a melhor referência clássica registrada. Capablanca e Morphy recebem estimativas internas de 2740 e 2700. Napoleão é um perfil recreativo. A força de jogo é simulada e depende da posição e da máquina.

A barra usa avaliação rápida na partida contra bots. A revisão calcula por mais tempo, então os valores podem variar. A posição inicial aparece neutra por convenção visual, sem modificar a avaliação usada para classificar a primeira jogada.

Nos perfis de mestres, a abertura consulta contagens de partidas por jogador em `players-book.json` — compiladas a partir do [PGN Mentor](https://www.pgnmentor.com/files.html), do [TWIC](https://theweekinchess.com/twic) e do [BrasilBase](https://brasilbase.pro.br/jsupi.php) — quando houver amostra disponível. Sem amostra ou ao sair do livro, o perfil usa o fallback curado em `style-book.mjs` e depois simulação baseada em motores. **Napoleão** é uma interpretação livre, diante das lacunas históricas documentadas sobre suas partidas ([Chess Notes / Edward Winter](https://chesshistory.com/winter/extra/napoleon.html)).

> **Estimativas internas.** Estilos e níveis internos são aproximações próprias do Roque, sem equivalência verificada com rating de site ou FIDE. Os perfis não representam identidade real nem qualquer endosso.

### Aprender e praticar

Em **Início → Cursos e desafio diário**, escolha uma aula ou resolva o problema do dia. Os três cursos trazem 12 aulas originais sobre fundamentos, tática e finais, com referências a partidas, estudos e livros de enxadristas. Cada exercício ensina uma linha específica. Outras jogadas legais podem ser boas.

O desafio muda à meia-noite local e usa a mesma posição para quem está na mesma data e versão. A sequência de dias e as aulas concluídas ficam neste dispositivo. Depois de acertar, use **Treino Espelho** para resolver a posição com as cores trocadas. A coluna de cada peça continua a mesma e a primeira fileira passa a ser a oitava.

Em **Sons e peças**, ouça a diferença entre um lance e uma captura, ajuste o volume e experimente as peças medievais ou de seleções. As opções Madeira, Microfone próximo e Sala usam [gravações de peças reais](sounds/README.md) disponíveis offline.

| Área | Como usar |
|---|---|
| **Professores** | Mentoria interativa local (`mentor.mjs`) acessível pela navegação lateral e diretamente pela revisão pós-jogo, permitindo continuar jogando a partir da posição após concluir a linha. |
| **Roteiro** | Roteiro diário personalizado com 3 passos acionáveis (Academia, Táticas e Meus erros / Pós-jogo), progresso real salvo localmente, sequência de dias e dica de estudo. |
| **Aprender** | 20 lições organizadas em 3 trilhas guiadas (*Fundamentos*, *Tática e Pretas* e *Finais*) e cinco módulos com barra de progresso e dica conceitual por tema. A última série vira o tabuleiro para treinar com as pretas. |
| **Aberturas** | Pesquise pelo nome ou pelo código ECO, como `C50`. Pratique uma das 3.732 linhas com qualquer cor. O exercício pede a sequência escolhida, mesmo quando existem outras jogadas válidas. |
| **Táticas** | Resolva posições entre 7.568 exercícios locais com dicas didáticas por tema e seta explicativa. O app procura problemas próximos da sua pontuação e executa as respostas do adversário. |
| **Meus erros** | Refaça até 250 posições selecionadas em revisões concluídas. O treino do dia inclui as novas posições e aquelas cuja data de revisão chegou. |
| **Histórico** | Consulte resultados, variações de rating, vitórias por cor, treinos e precisão das partidas revisadas. Clique em uma partida para reabri-la. |
| **Estatísticas** | Painel pessoal offline calculado a partir do perfil local (`localStorage`), acessível pela barra lateral e pelo bloco de perfil no **Início**. Partidas revisadas antes da 3.5 podem ter dados detalhados incompletos até você revê-las novamente. |

![Exercício O salto do cavalo, com instruções e tabuleiro interativo](docs/img/aprender.png)

O reconhecimento de aberturas consulta **3.865 posições**. A diferença em relação às 3.732 linhas é intencional. Uma base identifica a posição no tabuleiro, enquanto a outra fornece sequências para praticar. O jogo pode reconhecer uma abertura alcançada por outra ordem de lances. Ao sair da teoria, mantém o último nome reconhecido. Algumas variantes ainda aparecem em inglês.

<a name="amigos"></a>
## Jogar com amigos

O anfitrião usa o app e o convidado precisa apenas de um navegador. É possível testar a conexão sozinho com duas janelas.

1. Conecte os aparelhos à mesma rede privada. No Roque, abra **Amigos**.
2. Escolha o endereço da rede do computador e clique em **Abrir sala**. Para testar no mesmo computador, escolha **Só neste computador**.
3. Use **Copiar convite** e envie o link completo em particular. O convidado deve abrir o link no navegador. O endereço do anfitrião é diferente e deve ficar com ele.
4. O anfitrião começa de brancas. A sala indica a conexão e de quem é a vez. Se o convidado recarregar a página, o mesmo link recupera a posição enquanto a sala existir.
5. Ao final, os dois podem escolher **Revanche**. Depois do segundo voto, o tabuleiro é reiniciado e as cores são trocadas.

> **Privacidade da sala.** O link dá acesso à vaga do convidado. Quem o receber poderá jogar nessa vaga. A conexão usa HTTP sem criptografia. Use uma rede de confiança e não exponha a porta à internet. Fechar a janela da sala encerra o servidor e apaga a partida.

As salas de **Amigos LAN** são para duas pessoas na mesma rede privada, sem relógio, dicas, ranking, revisão pós-jogo ou histórico permanente. O Discord pode servir para enviar o convite, mas não há integração com ele.

### Jogar pela Internet (portal web separado)

O botão **Internet** é separado de **Amigos LAN** e nunca embute login ou credenciais dentro do Electron. Ele abre o portal web separado (`online/server.cjs`) diretamente no navegador padrão do sistema por meio de IPC validado no processo principal:

- **Com `ROQUE_ONLINE_URL` configurada (apenas HTTPS):** clicar em **Internet** abre diretamente o endereço HTTPS configurado no navegador padrão.
- **Sem configuração:** o app abre um painel honesto explicando como iniciar o servidor separado localmente com `npm run online` (acessível apenas em `http://127.0.0.1:8787`, sem expor nada publicamente) ou informar o endereço `https://...` do servidor de um anfitrião, validado no processo principal antes de abrir no navegador.

<a name="analise"></a>
## Como interpretar a revisão

![Resumo da partida com indicadores nos reis, precisão e categorias por jogador](docs/img/resumo.png)

Use **Resumo** para comparar os dois lados. Clique em uma contagem para chegar a uma jogada daquela cor. **Lances** permite percorrer a partida. **Estatísticas** compara capturas, xeques e desempenho por trecho.

![Revisão do mate do pastor com avaliação, gráfico e opção de refazer o lance](docs/img/revisao.png)

Na posição acima, as pretas acabaram de jogar **3...Cf6**. A dama branca já ataca f7 com apoio do bispo de c4. A revisão aponta o mate em f7 e permite voltar ao momento da decisão. O tabuleiro usa a notação internacional em inglês, por isso o cavalo aparece como `N` e a dama como `Q`.

| Controle | Ação |
|---|---|
| ← e → | Voltar ou avançar um lance individual. |
| Home e End | Ir à posição inicial ou final. |
| Gráfico | Clicar em um ponto para ir àquela posição. |
| **Maior erro** e **Próximo erro** | Percorrer seus lances com perda relevante e chances perdidas. |
| **Refazer este lance** | Tentar a primeira escolha do motor a partir da posição anterior. |
| **Explorar posição** e **Voltar à partida** | Testar variantes livres no tabuleiro durante a revisão e retornar à posição original da partida. |

O Stockfish analisa as posições em sequência, com profundidade de 12 plies e até duas opções para comparação. O painel mostra uma sugestão de cada vez. Na avaliação numérica, valores positivos favorecem as brancas e negativos favorecem as pretas. Uma unidade corresponde aproximadamente ao valor de um peão. Uma sequência de mate recebe tratamento próprio.

### Classificações na revisão

O motor avalia a posição antes e depois da jogada em **12 meios-lances**. Para quedas de pelo menos 10 pontos percentuais na expectativa, confere a posição resultante em profundidade 17 se ainda houver jogo. A partir dessas avaliações, o Roque aplica um **modelo heurístico próprio** baseado em **perda de expectativa logística ajustada conforme o rating** do lado que jogou, verificando primeiro os casos especiais. Assim, o impacto de um lance depende tanto do contexto da posição quanto da faixa de rating estimada.

| Categoria | Critério resumido |
|---|---|
| Lance de livro | A nova posição tem uma identificação de abertura diferente da anterior sem perda relevante de expectativa. |
| Lance forçado | Quando existe apenas um lance legal na posição, ele é tratado como lance forçado, preservando o motivo específico sem inflar brilho nem marcar erro indevido. |
| Genial (`!!`) | Sacrifício justificado: oferece material real com compensação tática ou posicional confirmada pelas verificações heurísticas da revisão. |
| Grande lance (`!`) | Única boa opção na posição (vantagem clara sobre a segunda alternativa) ou lance de virada decisiva. |
| Melhor lance (`★`) | Coincide com a primeira escolha do motor (ou com o único lance legal forçado) quando não recebe uma classificação mais específica. |
| Chance perdida (`×`) | Deixa escapar um mate detectado ou uma oportunidade clara de vantagem recém-oferecida pelo adversário. |
| Excelente, bom, imprecisão, erro ou erro grave | Definidos pelas faixas de perda de expectativa logística conforme o rating de quem jogou. Lances críticos alimentam os filtros de erros e a fila de **Meus erros**, ordenados pela maior perda de expectativa. |

> **Modelo próprio sem alegação de paridade.** As classificações do Roque seguem critérios heurísticos próprios a 12 plies e não reivindicam paridade nem precisão idêntica às classificações de plataformas externas. Uma análise mais profunda pode chegar a outra conclusão. Os detalhes estão em [analysis.mjs](analysis.mjs) e [replay.mjs](replay.mjs).

Referências públicas consultadas no desenho conceitual da classificação de lances:
- [Chess.com Support — How are moves classified?](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc)
- [Chess Review — Calibração de lances brilhantes (`BRILLIANT_MOVES.md`)](https://github.com/T-Julsgaard/Chess-Review/blob/main/tools/calibration/BRILLIANT_MOVES.md)
- [chess.com.puter — Documentação de classificação de lances (`MOVE_CLASSIFICATION.md`)](https://github.com/reynoldsnlp/chess.com.puter/blob/main/MOVE_CLASSIFICATION.md)

### Quatro números diferentes

- **Rating pessoal** começa em 800. Partidas contra mestres simulados ou com falha de motor são treinos sem pontos. As demais partidas contra bots sem ajuda usam uma atualização Elo com fator 32. Contra um adversário do mesmo rating, uma vitória vale 16 pontos, uma derrota tira 16 e um empate mantém o valor.
- **Rating tático** começa em 600. Resolver de primeira soma 10. Resolver depois de errar ou pedir dica desconta 5. Os limites são 300 e 2.400.
- **Precisão** estima a qualidade das escolhas naquela partida. A versão estável mostra a precisão dos dois lados e uma divisão por trechos do jogo. A precisão inclui os lances de livro.
- **Rating da partida** é uma escala experimental do Roque. Para cada lado, considera a qualidade média fora do livro, suavizada com quatro lances de referência a 75%. A estimativa é arredondada à dezena mais próxima usando `300 + 2300 × qualidade⁴`, com qualidade entre 0 e 1. Sem lances fora do livro, o painel mostra um traço. Com menos de oito, aparece um asterisco. Não há calibração com o Elo oficial.

<details>
<summary>Como a precisão é calculada</summary>

Para cada lance classificado, o Roque aplica a fórmula abaixo à perda de expectativa, de 0 a 1.

```text
pontos do lance = arredondar(100 × exp(−3,5 × perda))
precisão da cor = arredondar(média(pontos dos lances daquela cor))
```

O cálculo é separado por cor. A divisão por fase usa uma aproximação por duração. O início cobre os lances individuais 1 a 16, o meio vai de 17 a 60 e o fim começa no 61º. Cada jogada de uma cor conta como um lance individual. Trechos sem lances ficam sem valor. Veja [metrics.mjs](metrics.mjs).

</details>

<a name="historia"></a>
## Da primeira ideia à versão atual

| Etapa | O que mudou e por quê |
|---|---|
| [Primeira versão · 280891b](https://github.com/AntonioCiorceroJunior/Roque/commit/280891b) | O objetivo inicial era jogar e aprender offline em dois sistemas operacionais. O Electron permitiu manter a mesma interface no Mac e no Windows. A primeira versão reuniu cinco adversários, oito lições, histórico e revisão local. |
| [Treino e bots · 0e24d7c](https://github.com/AntonioCiorceroJunior/Roque/commit/0e24d7c) | Reduzir a força de um motor não basta para imitar o jeito humano de jogar. O Maia-3 passou a orientar os novos perfis, enquanto o Stockfish continuou responsável pela análise. Chegaram relógio, táticas, treino de aberturas e repetição dos próprios erros. |
| [Amigos · ac885ec](https://github.com/AntonioCiorceroJunior/Roque/commit/ac885ec) | Para jogar com irmãos e amigos sem pedir que todos instalassem o app, o Roque passou a abrir uma mesa temporária no computador do anfitrião. A primeira entrega de multiplayer foi limitada à rede local. |
| [Revisão visual · 0a3eea0](https://github.com/AntonioCiorceroJunior/Roque/commit/0a3eea0) e [marcas dos reis · 701d554](https://github.com/AntonioCiorceroJunior/Roque/commit/701d554) | A próxima prioridade passou a ser a leitura do resultado. A ideia é mostrar os dois jogadores lado a lado, deixar os momentos importantes visíveis no tabuleiro e abrir os detalhes só quando o jogador quiser. O trabalho ficou em uma branch separada. |

### Referências que influenciaram o desenho

Na pesquisa de projetos públicos, cada referência ajudou a responder uma pergunta diferente. Estes são projetos estudados, não dependências obrigatórias.

| Pergunta | Referência |
|---|---|
| Como organizar repertórios e motores em um aplicativo de mesa? | [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant) |
| Como transformar uma partida em material de treino? | [Ruru Chess](https://github.com/RuruChess/ruru-chess) e [Knight’Mare Chess](https://github.com/sam-shabbir/knight-mare-chess) |
| Como explicar um lance sem lotar a tela de variantes? | [What’s This Position](https://github.com/acunli/whatsthisposition) e [Chess Review](https://github.com/T-Julsgaard/Chess-Review) |
| Como combinar análise de xadrez com um assistente local? | [Patzer](https://github.com/SikamikanikoBG/patzer) |
| Como estruturar estatísticas pessoais de partidas e aberturas (referência conceitual, sem código copiado)? | [chess-opening-stats](https://github.com/cindehaa/chess-opening-stats) e [Lichess Insight](https://github.com/lichess-org/lila/tree/master/modules/insight) |

A experiência anterior com o projeto de tabuleiro *Ilhas do Império* também inspirou a validação dos turnos pelo anfitrião, a indicação de presença e a retomada de partidas. Na construção do Roque, o Ollama com Qwen ajudou a gerar e revisar código. O Gemini 4 Neon pelo Antigravity e o GPT-6.2 Sol contribuíram com revisões do multiplayer e dos testes. Essas ferramentas de desenvolvimento não são necessárias para jogar.

<a name="arquitetura"></a>
## Como o projeto funciona por dentro

```mermaid
flowchart TD
    App["Roque · Electron"] --> Jogo["Partida local"]
    Jogo --> Regras["chess.js · regras e posição"]
    Jogo --> Tela["Chessground · tabuleiro"]
    Jogo --> Bot["Stockfish ou Maia-3"]
    Jogo --> Historico["Histórico local"]
    Historico --> Analise["Stockfish · revisão"]
    Analise --> Treino["Meus erros"]
    Jogo -. "Explicar lance" .-> Professor["Stockfish e regras de xadrez"]
    App --> Sala["Amigos · servidor temporário"]
    Sala --> Regras
    Convidado["Navegador do convidado"] <-->|"HTTP na rede local"| Sala
```

| Arquivos | Responsabilidade |
|---|---|
| [main.cjs](main.cjs) e [preload.cjs](preload.cjs) | Janelas do Electron, seleção de rede LAN, abertura da sala e IPC seguro do portal **Internet** (`ROQUE_ONLINE_URL` HTTPS / loopback `127.0.0.1:8787`). |
| [index.html](index.html), [style.css](style.css), [studio.css](studio.css), [v31.css](v31.css), [cafe.css](cafe.css), [cafe.mjs](cafe.mjs), `gallery.css` e [app.mjs](app.mjs) | Interface principal responsiva (940×720+), tema claro **Névoa** / **Escuro** alternativo, nova galeria de retratos, notação didática em 3 modos, partida, falas contextuais dos bots, controles, pontos, histórico, portal Internet e integração com roteiro e professores. |
| [bots.mjs](bots.mjs), [clock.mjs](clock.mjs), [rivals.mjs](rivals.mjs), [human.mjs](human.mjs), `style-book.mjs` e [ai/](ai/) | Avatares SVG variados e originais, bots originais, perfis de mestres, Napoleão, opções diretas de Stockfish 17.1 Lite e Maia-3, fallback curado de estilos, falas contextuais, galeria interativa, relógio e inferência local do Maia-3 5M com ONNX Runtime Web. |
| [engine.mjs](engine.mjs), [analysis.mjs](analysis.mjs), [metrics.mjs](metrics.mjs) e [replay.mjs](replay.mjs) | Comunicação com o Stockfish 17.1 Lite em Web Worker, classificação, precisão, gráfico, navegação, exploração livre de posição com retorno à partida, explicação de iniciante e ponte ao professor na revisão. |
| [study.mjs](study.mjs), [learn.mjs](learn.mjs), [tactics.mjs](tactics.mjs) e [spacing.mjs](spacing.mjs) | Roteiro diário personalizado, trilhas da Academia, explicações didáticas para iniciantes, progresso local, lições, exercícios e repetição espaçada. |
| `mentor.mjs` e `mentor.css` | Módulo de professores integrado ao botão **Professores** (`#teachers`), à ponte da revisão e com continuação jogável após a linha. |
| `insights.mjs` e `insights.css` | Painel offline de **Estatísticas** pessoais (`#insights`), consolidando o histórico e os resumos de revisão salvos no perfil local. |
| `online/server.cjs` | Servidor web separado iniciado com `npm run online`, aberto no navegador padrão via botão **Internet**. |
| [openings/](openings/), [openings.json](openings.json) e [lines.json](lines.json) | Dados de origem, nomes traduzidos, índice por posição e sequências de estudo. |
| [lessons.json](lessons.json), [puzzles.json](puzzles.json), [rivals.json](rivals.json) e `players-book.json` | Conteúdo das lições, exercícios táticos, parâmetros dos 48 perfis adicionais do Maia-3 e contagens de abertura por jogador (PGN Mentor, TWIC e BrasilBase). |
| [room.cjs](room.cjs) e [match.cjs](match.cjs) | Servidor HTTP, credenciais por vaga, estado da sala, regras de turno, desistência e revanche. |
| [table.html](table.html), [table.css](table.css), [board.mjs](board.mjs) e [lib.js](lib.js) | Tela compartilhada entre o anfitrião e o navegador convidado, com as bibliotecas do tabuleiro empacotadas. |

**Posições e partidas.** O histórico usa PGN para reconstruir os lances. Cada posição pode ser representada em FEN. As quatro primeiras partes da FEN identificam a posição no índice de aberturas. O motor recebe jogadas em formato UCI, como `e2e4`, e a interface exibe a notação de xadrez, como `e4`.

**Sincronização da sala.** O navegador consulta `/sync` aproximadamente a cada 1,1 segundo. Cada ação leva a credencial da vaga e a revisão da partida. O servidor do anfitrião valida o turno, a revisão e a legalidade do lance. Se duas ações chegarem para a mesma revisão, a primeira válida altera a posição e a outra recebe o estado atualizado. O cliente pode se reconectar sem reconstruir a partida do zero.

**Dados pessoais.** O perfil do aplicativo usa `localStorage` para jogos encerrados, pontuações, lições, erros e preferências de som e tabuleiro. Não há sincronização de contas ou backup automático em nuvem. Limpar os dados do perfil pode apagar esse progresso. A sala de amigos mantém o estado apenas na memória do anfitrião.

### Professor Stockfish offline

Em **Professores**, **Jogar daqui** e **Cursos**, use **Consultar Stockfish** para comparar uma jogada com a sugestão do motor. Em partidas contra bots, use **Explicar lance**. A análise não precisa de conta, rede ou modelo de linguagem.

O motor calcula a partir da posição atual ou da posição anterior à tentativa em revisão. O Roque confere os lances em uma cópia do tabuleiro e descreve o que acontece em português. A linha da aula tem um objetivo didático e pode diferir da primeira escolha do motor. A análise é curta e pode mudar com mais tempo de cálculo. Cada resposta mostrada é uma possibilidade.

## Desenvolvimento e testes

Execute os comandos na raiz do projeto após `npm ci`.

| Comando | Resultado |
|---|---|
| `npm start` | Abre o aplicativo desktop. |
| `npm run online` | Inicia o servidor web separado (`online/server.cjs`) em loopback local (`http://127.0.0.1:8787`). |
| `npm test` | Exercita a interface em perfil temporário, incluindo lições, partida, rating, revisão, Maia-3, repetição de erros, galeria de bots, roteiro diário e conexão pós-jogo. |
| `npm run test:friends` | Abre Electron e Google Chrome, joga com os dois lados, recarrega a página, pede revanche e verifica o encerramento do servidor. Exige Chrome instalado. |
| `npm run test:mentor` | Exercita o módulo de professores (`mentor-test.cjs`). |
| `npm run test:online` | Executa os testes do portal web separado (`online/test.cjs`). |
| `npm run test:variation` | Exercita a exploração de posição e o retorno à partida na revisão (`variation-test.cjs`). |
| `npm run test:continuation` | Exercita a continuação jogável após a linha no professor (`continuation-test.cjs`). |
| `npm run test:strength` | Exercita os perfis de força e motores (`strength-test.cjs`). |
| `npm run test:style` | Exercita o livro de abertura por jogador e o fallback curado de estilos (`style-book-test.cjs`). |
| `npm run test:insights` | Exercita o painel offline de Estatísticas (`insights-test.cjs`). |
| `npm run test:circuit` | Verifica os repertórios, o seletor de mestres e a exploração em paralelo ao duelo. |
| `npm run test:duel` | Exercita a escolha de lances e os controles de espectador no Electron. |
| `npm run test:evaluation` | Verifica a barra na partida, ao desfazer e na revisão. |
| `npm run test:grading` | Exercita o modelo heurístico de classificação de lances (`grading-test.cjs`). |
| `npm run lib` | Recria `lib.js` com chess.js e Chessground para a mesa de amigos. |
| `npm run mac` | Gera `dist/v3.9.1/Roque-darwin-arm64/Roque.app`. |
| `npm run win` | Gera a pasta `dist/v3.9.1/Roque-win32-x64/` com `Roque.exe` e seus arquivos. |

O código de inferência em [human.mjs](human.mjs) e o arquivo empacotado em [ai/human.js](ai/human.js) têm funções diferentes. O aplicativo carrega o segundo. Se você modificar o primeiro, recrie o pacote com o esbuild instalado pelo projeto.

```sh
npx esbuild human.mjs --bundle --alias:onnxruntime-web=onnxruntime-web/wasm --format=esm --minify --outfile=ai/human.js
```

Os scripts de empacotamento substituem a saída anterior do mesmo alvo. O comando de Windows produz uma pasta. A criação do ZIP é uma etapa separada. Os scripts foram usados no macOS.

**Validação da 2.2.** As duas suítes passaram no Mac, inclusive para a revanche, a navegação pelos erros e os indicadores nos reis. O pacote do Mac passou pela suíte de jogo. O ZIP do Windows foi conferido, sem execução nesse sistema.

**Validação da 2.1.** Os dois testes automatizados passaram em uma cópia limpa da `main` no Mac. O teste da sala usa dois clientes no mesmo computador, com o navegador em dimensões de celular. Também foram exercitados turnos inválidos, revisão desatualizada, reconexão, lances simultâneos e votos de revanche. A integridade do ZIP do Windows e a igualdade do conteúdo `app.asar` entre os pacotes foram verificadas. Ainda faltam testes em Windows real e em aparelhos físicos distintos.

<details>
<summary>Problemas comuns</summary>

- **O convite não abre em outro aparelho.** Confira se o anfitrião selecionou o IP da rede e manteve a janela aberta. Um link com `127.0.0.1` serve apenas para o próprio computador. Uma rede de convidados pode isolar os aparelhos.
- **O rating não mudou.** Confira se usou ajuda, desfez uma jogada ou entrou em uma sala de amigos. Esses modos não pontuam.
- **A análise apareceu no jogo, mas não nas estatísticas.** Aguarde a indicação de conclusão da revisão antes de fechar a janela.
- **A revisão não abre no código em desenvolvimento.** Confira a branch com `git branch --show-current`. Para jogar sem misturar seus arquivos locais, faça uma cópia limpa da `main` em outra pasta.

</details>

<a name="retomada"></a>
## Onde paramos e como retomar

### Cursos e personalização em desenvolvimento

Execute `npm run test:courses` para conferir as linhas das aulas e o fluxo interativo. Os recursos desta seção estão no código em desenvolvimento e ainda não fazem parte dos downloads.

### 3.9.1 em desenvolvimento

No apuro de tempo, o Duelo mostra **Estimativa** e deixa de usar a média histórica da posição. Uma resposta forçada costuma sair rápido. Quando há várias opções e só uma salva a partida, o mestre pode gastar mais tempo. Com menos de um segundo, o próprio cálculo do motor pode ocupar quase toda a espera.

Para conferir o relógio, o motor e a interface do Duelo, execute `npm run test:duel`. Os downloads acima continuam na versão 3.9.0.

### Novidades da versão 3.6

1. **Explorar posição na revisão:** modo para testar variantes livres diretamente no tabuleiro durante a revisão e voltar à posição original da partida.
2. **Continuação jogável nos Professores:** ao concluir a linha do professor, é possível continuar jogando a partir daquela posição.
3. **Perfis de mestres, Napoleão e motores diretos:** além dos 53 bots originais, a galeria passa a incluir novos perfis de mestres, Napoleão e opções diretas de **Stockfish 17.1 Lite** e **Maia-3**. Na abertura, quando houver amostra para o jogador, o perfil consulta contagens de partidas em `players-book.json` ([PGN Mentor](https://www.pgnmentor.com/files.html) e [TWIC](https://theweekinchess.com/twic)); sem amostra, recorre ao fallback curado em `style-book.mjs` e depois à simulação baseada em motores. Napoleão é uma interpretação livre em razão das lacunas históricas ([chesshistory.com](https://chesshistory.com/winter/extra/napoleon.html)). Estilos e níveis internos são estimativas sem equivalência verificada com rating de site ou FIDE, sem representar identidade real ou endosso.
4. **Scripts e empacotamento 3.6.0:** versão atualizada para `3.6.0`, adicionados os scripts `test:variation`, `test:continuation`, `test:strength`, `test:style` e `test:insights`, e `npm run mac` / `npm run win` atualizados para `dist/v3.6` preservando as exclusões.

### Novidades da versão 3.5

1. **Estatísticas pessoais offline:** novo botão **Estatísticas** (`#insights`) na barra lateral, ao lado de **Histórico**, e atalho clicável no bloco de perfil (**Você + rating**) na tela **Início**.
2. **Perfil local e revisões antigas:** tudo é calculado offline a partir dos dados salvos no perfil deste dispositivo (`localStorage`), sem conta ou envio externo. Partidas revisadas em versões anteriores podem aparecer com dados detalhados incompletos (como precisão por fase e contagem por categoria) até que sejam revistas novamente — refazer a revisão atualiza esses dados sem alterar o rating.
3. **Referências conceituais (sem código copiado):** desenho inspirado conceitualmente em [chess-opening-stats](https://github.com/cindehaa/chess-opening-stats) e [Lichess Insight](https://github.com/lichess-org/lila/tree/master/modules/insight).
4. **Empacotamento 3.5.0:** versão atualizada para `3.5.0` com `npm run mac` e `npm run win` apontando para `dist/v3.5`.

### Novidades da versão 3.3

1. **Nova galeria de retratos originais:** retratos originais dedicados aos **53 bots** offline e aos **4 professores**, com estilo próprio em `gallery.css` carregado após `cafe.css` para destacar personalidade e facilitar a escolha por iniciantes.
2. **Notação didática em 3 modos:** leitura flexível dos lances em 3 modos didáticos, permitindo evoluir gradualmente da leitura amigável para iniciantes até a notação padrão do xadrez.
3. **Mudança de tema para Névoa (desktop e portal web):** tema claro padrão reequilibrado para cinza claro/pérola neutro predominante, cartões brancos, barra lateral cinza grafite (ajustada para `940×720`), tipografia antracite, detalhes bronze/café sutis e acento azul petróleo nos botões de ação. O seletor na barra lateral alterna entre **Névoa** e o tema **Escuro** alternativo preservado, mantendo compatibilidade com a preferência salva (`roqueUiTheme`) e sem alterar as cores do tabuleiro ou das peças.
4. **Empacotamento 3.3.0:** versão atualizada para `3.3.0` e scripts `npm run mac` e `npm run win` apontando para `dist/v3.3` com as exclusões preservadas.

### Novidades da versão 3.2

1. **Navegação 940×720 aprimorada:** barra lateral compacta com rótulos legíveis em todas as dimensões suportadas (sem barras de rolagem indevidas na tela principal), separando claramente **Amigos LAN**, **Internet** e **Professores**.
2. **Integração de Professores e Portal Internet seguro:** `index.html` carrega `mentor.mjs` e `mentor.css` ligados ao botão `#teachers`; o botão **Internet** (`#online`) abre o portal web separado apenas no navegador padrão via IPC validado no `main.cjs` (`ROQUE_ONLINE_URL` HTTPS ou loopback `http://127.0.0.1:8787`, além de campo opcional HTTPS do anfitrião validado no processo principal), sem nunca embutir login no Electron.
3. **Personalidade dos bots:** avatares originais muito mais variados para todos os 53 perfis (paletas, penteados, expressões, acessórios e detalhes exclusivos dos 5 bots Stockfish) acompanhados de falas contextuais não intrusivas e dispensáveis durante a partida.
4. **Revisão para iniciantes e Academia com trilhas:** explicação em português simples do lance e da avaliação na aba **Lances**, ponte direta ao professor (`#walkOpenTeacher` e `#reviewOpenTeacher`) e Academia organizada em 3 trilhas guiadas com acompanhamento por trilha.

### Novidades da versão 3.1

1. **Tela de jogo coesa e responsiva:** barra lateral clara com acesso ao **Roteiro**, cabeçalhos de jogador com avatares locais, destaque de turno, tabuleiro responsivo em todas as janelas e modais unificados (incluindo Histórico com cartões de resumo).
2. **Galeria interativa de bots:** 53 avatares originais gerados localmente em SVG offline, busca instantânea, filtros por motor (**Maia-3** e **Stockfish**) e por faixa de nível, recomendações personalizadas pelo seu rating e sincronização direta com `#bot` e **Nova partida** — preservando intactos os parâmetros reais de cada adversário.
3. **Roteiro diário e conexão pós-jogo:** meta diária em 3 etapas personalizadas (Academia, Táticas e Meus erros/Pós-jogo) com registro real salvo em `localStorage` (`studyPlan`), sequência de dias, dicas didáticas nos exercícios e painel de **Conexão pós-jogo** na revisão ligando erros e fases mais fracas diretamente aos treinos e aulas.

### Academia Roque · 3.0 local

![Aula da Academia com tabuleiro e trilha de progresso](docs/img/academia.png)

1. Abra **Aprender**. A primeira aula pendente aparece automaticamente. Escolha outro módulo ou um dos quatro números para voltar a uma posição. **Ver ideia** desenha uma seta. Só jogar o lance solicitado registra a conclusão, inclusive se você usou a dica.
2. **Praticar tema** abre exercícios da mesma categoria sem alterar o rating tático. Os temas são amplos e podem exigir outra solução.
3. Na revisão de uma partida, abra um lance com alternativa. **Comparar** volta à posição anterior, com o lance jogado em vermelho e a sugestão do Stockfish em verde. **Resposta** mostra o que o adversário poderia jogar depois do lance real. **Voltar** restaura o tabuleiro da partida.
4. Ao concluir a análise, as posições críticas entram em **Meus erros**. A primeira tentativa do dia define a próxima revisão. Erro ou dica trazem a posição de volta amanhã. Acertos consecutivos sem ajuda espaçam as revisões em 2, 5, 12 e 30 dias. O intervalo máximo se repete. A agenda usa a data local e a posição completa em FEN. Não há notificações externas.

![Duas opções antes de um mate, no mesmo tabuleiro](docs/img/comparacao.png)

A pesquisa incluiu a [revisão do RuruChess](https://github.com/RuruChess/ruru-chess/blob/main/src/core/review.ts), a [calibração do Chess Review](https://github.com/T-Julsgaard/Chess-Review/blob/main/lib/calibrated-review.js), [exercícios pessoais do Patzer](https://github.com/SikamikanikoBG/patzer/blob/main/server/src/chess/gamePuzzles.ts), [prática no En Croissant](https://github.com/franciscoBSalgueiro/en-croissant/blob/HEAD/src/components/panels/practice/PracticePanel.tsx), [sessões do Lichess](https://github.com/lichess-org/lila/blob/HEAD/ui/puzzle/src/session.ts) e [temas do Knight Mare](https://github.com/sam-shabbir/knight-mare-chess/blob/HEAD/puzzles.js). A agenda do Roque usa intervalos próprios em [spacing.mjs](spacing.mjs).

Na versão 2.2 a aba **Resumo** apresenta as dez categorias dos dois jogadores. **Ótimo** corresponde a Excelente e **Capivarada** a Erro grave. Os símbolos também aparecem na posição revisada e na lista de lances. O troféu marca o rei vencedor, a bandeira indica derrota e os sinais de igualdade mostram empate. O xeque tem destaque vermelho. Os indicadores também aparecem nas salas, que continuam sem análise pós-partida.

A interface usa [Lucide](https://github.com/lucide-icons/lucide) e Nunito Sans, com licenças em [ui/](ui/). As próximas verificações incluem o uso no Windows e a calibração da estimativa de desempenho com partidas de diferentes durações.

### Ideias para etapas posteriores

- Salas privadas pela internet com convites revogáveis, transporte criptografado e retomada entre redes diferentes.
- Histórico entre amigos, placar do grupo, espectadores e torneios particulares.
- Mais lições, treinos por dificuldade e acompanhamento da evolução por abertura.

Esses itens estão em planejamento. Não há serviço público de partidas ativo.

## Créditos e licença

O código do Roque está sob [GPL-3.0-only](LICENSE). As bibliotecas, modelos, fontes, peças e bases de dados mantêm suas respectivas licenças.

- [chess.js](https://github.com/jhlywa/chess.js) para regras, [Chessground](https://github.com/lichess-org/chessground) para o tabuleiro e peças Cburnett, [Electron](https://github.com/electron/electron) para o desktop e [Playwright](https://github.com/microsoft/playwright) para testes.
- [Stockfish.js](https://github.com/nmrugg/stockfish.js) e [Stockfish](https://github.com/official-stockfish/Stockfish) para análise e jogo.
- [Maia-3](https://github.com/CSSLab/maia3), [maia3-js](https://www.npmjs.com/package/maia3-js) e [ONNX Runtime](https://github.com/microsoft/onnxruntime) para a previsão local de lances. Consulte os avisos em [ai/](ai/).
- [Aberturas](https://github.com/lichess-org/chess-openings) e [problemas táticos do Lichess](https://database.lichess.org/#puzzles), disponibilizados sob CC0.
- Contagens de abertura por jogador em `players-book.json` compiladas a partir do [PGN Mentor](https://www.pgnmentor.com/files.html), do [TWIC](https://theweekinchess.com/twic) e do [BrasilBase](https://brasilbase.pro.br/jsupi.php); referência histórica sobre lacunas nas partidas atribuídas a Napoleão em [Chess Notes / Edward Winter](https://chesshistory.com/winter/extra/napoleon.html) (sem endosso ou vínculo).
