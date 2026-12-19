# Roque · visão, comparação e plano de evolução

**Leitura obrigatória antes de contribuir ou retomar o desenvolvimento.**
Referência de 18 de dezembro de 2026 · [Roque 3.9.0](https://github.com/AntonioCiorceroJunior/Roque/releases/tag/v3.9.0) · [Voltar ao README](../README.md)

O Roque nasceu para um grupo de irmãos e amigos que quer jogar junto e aprender com as próprias partidas. A pergunta que guia o produto é simples. **Depois de perder, consigo descobrir onde errei, entender a ameaça e tentar de novo?**

O Chess.com Diamond é a referência de comparação para facilidade de uso, acabamento visual e revisão. O Roque tem identidade própria. Queremos reunir **aprendizado personalizado, IA local e simulação de enxadristas reais** em uma experiência acessível em português.

Ao retomar o projeto, confira a versão atual no [package.json](../package.json) e leia também [Onde paramos](../README.md#retomada). Este documento registra o ponto de partida da 3.9. As versões futuras são propostas para discussão. Uma mudança só deve ser tratada como entregue quando estiver implementada e verificada.

**3.9.1 em desenvolvimento.** No Duelo, o tempo restante e a dificuldade do lance orientam a estimativa durante o apuro. Em nove testes com Stockfish no ritmo 3+2, a resposta forçada saiu antes da decisão crítica com 15, 4 e 0,9 segundos no relógio. Com 0,9 segundo, os tempos da posição calma e da crítica ficaram próximos pelo custo do cálculo. Esses testes cobrem posições isoladas.

## 1. O que vale preservar

Na versão de desenvolvimento, **Cursos** reúne 12 aulas interativas e um desafio diário offline com sequência local. O **Treino Espelho** troca as cores para praticar a mesma ideia de outra perspectiva. As referências são didáticas, sem afiliação com os mestres. A personalização inclui gravações reais de peças de xadrez e peças temáticas. A comparação abaixo mantém o recorte histórico da 3.9.

**Professor Stockfish em desenvolvimento.** O jogo contra bots, os cursos e os professores compartilham a análise local do Stockfish. O tabuleiro valida os lances antes da explicação em português. O aluno pode comparar sua tentativa com a linha da aula e a principal continuação calculada. O motor faz uma busca limitada e pode mudar de preferência.

- **Uma decisão de cada vez.** Na revisão, mostre primeiro o lance, a consequência e uma alternativa compreensível. Deixe as linhas extensas disponíveis sob demanda.
- **Português para quem está começando.** Combine linguagem natural e notação. Por exemplo, “Peão para d4 (3.d4)” e “Cavalo para d4 (3.Cd4)” ensinam a diferença entre os dois lances.
- **Liberdade para experimentar.** Permita jogar outra linha, voltar à posição de estudo ou acompanhar o duelo que continuou em segundo plano.
- **Autonomia.** Preserve o jogo, o treino e a análise offline. O usuário pode começar sem conta, assinatura ou chave de API.
- **Simulação transparente.** Identifique a origem dos ratings, a quantidade de partidas observadas e os casos em que o motor estima uma decisão.

## 2. Diferenciais do Roque 3.9

A comparação considera o produto documentado ao público. Quando não encontramos um equivalente direto, isso indica o limite da pesquisa. Recursos, planos e aplicativos do Chess.com podem mudar.

| Experiência | O que o Roque permite | Comparação com o Chess.com |
|---|---|---|
| Duelo de mestres | Escolher as duas cores entre 377 perfis e assistir, por exemplo, a Carlsen × Supi ou Fischer × Kasparov. | O [Computer Chess Championship](https://support.chess.com/en/articles/8659222-how-do-i-watch-the-computer-chess-championship) transmite disputas entre motores. Não encontramos a mesma seleção livre de duas personalidades. |
| Torneio de bots | Escolher de dois a oito participantes para jogar todos contra todos, com placar e relógio. | Há torneios online para jogadores. Não encontramos o mesmo formato configurável de simulação histórica. |
| Repertório individual | Consultar frequências, repetir a resposta mais comum, variar pelo histórico ou comparar as opções com Stockfish. | O Chess.com oferece bots e explorador. O diferencial é reunir esses controles na simulação. |
| Ritmo individual | Combinar tempos observados por jogador, posição e ritmo com dificuldade, incremento e saldo. | Não encontramos controles equivalentes de simulação baseados no histórico de relógio de cada mestre. |
| Perfis de épocas diferentes | Usar a lista clássica mensal da FIDE para ativos e picos registrados para históricos e aposentados. Perfis anteriores à FIDE usam estimativas. | O diferencial é aplicar esses critérios ao elenco de um duelo configurável. |
| Estudo durante a transmissão | Arrastar uma peça, jogar uma variante e voltar ao vivo. Pausar antes de explorar preserva o instante original. | Existem ferramentas de análise nos dois produtos. Aqui a partida simulada pode continuar durante o estudo. |
| Progresso contra bots | Manter rating pessoal local. Pedir ajuda ou desfazer um lance transforma a partida em treino sem pontos. | As [partidas contra bots do Chess.com](https://support.chess.com/en/articles/8614091-how-can-i-play-against-the-chess-com-bots) não alteram o rating. |
| Uso offline e IA | Jogar e revisar no Mac ou Windows, com explicações opcionais pelo Ollama local. | O Roque reúne esses recursos sem assinatura e permite escolher a infraestrutura local. |
| Partidas privadas | Abrir uma sala na rede local pelo aplicativo ou hospedar o [portal web](../online/README.md) em servidor próprio. | O Chess.com opera sua própria rede de partidas e contas. |
| Personalização | Consultar o código, ajustar o projeto e executar uma versão própria. | Não encontramos distribuição equivalente do código da plataforma completa. |

### O que os números significam

- **377 perfis no Duelo** incluem 26 perfis originais e 351 adicionais exclusivos do modo espectador. A galeria convencional tem 53 bots originais. Não se deve anunciar 377 adversários diretamente jogáveis.
- **377 imagens locais** incluem 26 retratos anteriores, 247 fotos e 104 novas ilustrações. Preserve os [créditos e licenças](../portraits/credits.json). Ilustrações podem diferir da aparência real.
- **38.869 posições no livro adicional** dão suporte ao repertório. O grau de confiança varia. Em 40 dos perfis adicionais há apenas duas partidas. Fora da base, o motor assume. O estilo e a força são aproximações.
- **493.031 tempos de lance em 17.932 partidas** renderam 19.985 combinações repetidas de jogador, posição e ritmo em 328 perfis. A média aparece quando há pelo menos duas observações. As demais posições usam estimativas. A base histórica vem das [transmissões abertas do Lichess](https://database.lichess.org/#broadcasts).
- **Abertura rápida, cálculo quando importa.** No ritmo normal, o primeiro lance de cada lado tem até dois segundos de espera simulada. Linhas conhecidas até o quinto lance têm até 3,5 segundos. O cálculo do motor pode durar mais. Uma única resposta legal costuma ser rápida. Encontrar a única boa resposta entre várias legais pode exigir tempo.
- **Ratings distintos.** O rating pessoal acompanha o treino, o rating estimado da partida descreve uma atuação e o [rating FIDE](https://ratings.fide.com/download_lists.phtml) é uma referência externa mensal. Nenhum resultado no Roque altera o rating oficial.

## 3. O que os dois oferecem

| Área | O que já existe no Roque | Onde aprofundar |
|---|---|---|
| Jogo contra o computador | Níveis e personalidades, Stockfish e Maia, relógio, dicas, desfazer e barra de vantagem numérica. | Calibrar especialmente a faixa de 400 a 1.500. Evitar que um bot de 600–800 entregue peças repetidamente sem motivo. O Chess.com documenta mais de 100 personalidades com Komodo, incluindo bots adaptativos. |
| Revisão | Precisão por cor, rating estimado da partida, gráfico, estatísticas, navegação por categoria, variantes e opção de refazer erros. | Explicar consequências em português e validar a consistência das classificações em posições reais. |
| Classificação | Brilhante, grande lance, melhor lance, excelente, bom, imprecisão, erro, chance perdida e erro grave. | Os critérios são próprios. Um lance legal obrigatório pode receber estrela. O destaque de grande lance procura uma decisão difícil ou virada decisiva. |
| Professores | Quatro professores, orientação por lance, treino de aberturas e continuação a partir da posição estudada. | Tornar as explicações mais específicas, com exemplos e acompanhamento de dificuldades. O [Play Coach](https://support.chess.com/en/articles/10877257-how-do-i-play-against-the-coach) também orienta durante a partida. |
| Estudo | 20 lições, 3.732 linhas de abertura, 7.568 exercícios, revisão espaçada dos próprios erros e roteiro diário. | Aumentar a variedade e conectar o conteúdo às partidas recentes. |
| Histórico | Resultados, evolução local, estatísticas, revisão de partidas e exportação PGN. | Diferenciar desempenho por ritmo, fase da partida e habilidade. |
| Amigos e contas | Salas LAN e portal separado com contas, perfis e login Google opcional mediante configuração. | Integrar o fluxo ao aplicativo e disponibilizar hospedagem contínua para jogar de redes diferentes. |

A presença de um recurso não demonstra equivalência de qualidade. O [Diamond](https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me) inclui revisão ilimitada, explicações do treinador para os lances, configurações avançadas e estatísticas detalhadas. Alguns recursos comparados também existem em outros planos.

## 4. O que falta ou está incompleto frente ao Chess.com

| Área | Lacunas da versão 3.9 |
|---|---|
| Rede pública | Hospedagem permanente, busca automática de oponentes, rating competitivo por ritmo, classificação mundial e por país, detecção de trapaças e processo de revisão. |
| Comunidade | Lista de amigos, convites entre contas, chat de partida, clubes, comunidades e torneios online nos formatos Arena e suíço. |
| Acesso | Aplicativos nativos para Android e iOS, sincronização entre dispositivos e partidas por correspondência. |
| Ensino | Biblioteca ampla de videoaulas, cursos de mestres, sala de aula, treino avançado de finais, exploração de milhões de partidas e integração com cursos como os do [Chessable](https://www.chess.com/news/view/announcing-game-review-course-check). |
| Tática | Problema diário compartilhado, desafios cronometrados e duelos de resolução, comparáveis a [Puzzle Rush e Puzzle Battle](https://support.chess.com/en/articles/8608686-how-do-puzzles-work-on-chess-com). |
| Estatísticas | Indicadores por modalidade e habilidade, coleção de brilhantes, diagnósticos mais profundos e recomendações ligadas a exercícios. |
| Variantes | Chess960, quatro jogadores, Bughouse, Crazyhouse, Atomic, King of the Hill, Fog of War e Three-check. |

O portal privado é uma base funcional que exige configuração. Publicar o código no GitHub não coloca esse servidor no ar. As salas LAN têm duas vagas e não incluem relógio, ranking, dicas, revisão ou histórico permanente. Consulte os [limites do multiplayer](../README.md#amigos) e as [orientações sobre jogo limpo](jogo-limpo.md).

### Exemplo de diagnóstico desejado

O [Advanced Stats](https://support.chess.com/en/articles/15451190-how-do-i-use-advanced-stats) separa aberturas, tática, estratégia e finais por controle de tempo. A proposta para o Roque acrescenta gestão de tempo, defesa e ataque. Os valores abaixo são fictícios e ilustram o produto desejado.

| Aberturas | Tática | Estratégia | Finais | Gestão de tempo | Defesa | Ataque |
|---:|---:|---:|---:|---:|---:|---:|
| 920 | 780 | 640 | 480 | 850 | 590 | 960 |

> Nas últimas 20 partidas, você perdeu quatro finais em que tinha vantagem. Vamos rever o primeiro momento em que a vantagem desapareceu e depois treinar duas posições semelhantes?

Cada recomendação deve apontar para partidas verificáveis, mostrar o tamanho da amostra e oferecer um exercício. Com poucos dados, a interface deve admitir a incerteza.

## 5. Avaliação de produto na versão 3.9

Notas subjetivas da conversa de concepção, de 0 a 10. Servem para discutir prioridades. Não houve teste controlado, pesquisa com usuários ou medição independente. As notas de custo refletem a preferência por acesso sem assinatura.

| Área | Roque | Chess.com Diamond |
|---|---:|---:|
| Identidade visual | 7,5 | 9,5 |
| Facilidade de navegação | 7,0 | 9,5 |
| Qualidade dos bots | 6,5 | 9,0 |
| Revisão pós-partida | 7,0 | 9,5 |
| Professores virtuais | 5,5 | 8,5 |
| Treinamento de aberturas | 7,0 | 9,0 |
| Estatísticas | 6,0 | 9,5 |
| Multiplayer | 3,0 | 10 |
| Comunidade | 1,0 | 10 |
| Experiência offline | 9,5 | 5,0 |
| Personalização técnica | 9,5 | 5,0 |
| Simulação histórica | 8,0 | 4,0 |
| Custo para o usuário | 10 | 6,0 |

## 6. Plano de evolução proposto

A numeração registra a ordem sugerida na conversa. Ainda não há datas ou compromisso de lançamento. Jogar com amigos e irmãos pela internet continua sendo uma prioridade declarada e pode antecipar a frente de multiplayer.

| Versão proposta | Foco | Como reconhecer o avanço |
|---|---|---|
| 4.0 | Experiência visual | Revisar telas, navegação, animações e sons. Conseguir iniciar, revisar e treinar sem perder de vista o tabuleiro. |
| 4.1 | Inteligência dos bots | Comparar decisões em posições de teste por faixa de rating, medir erros e validar repertórios e estilos individuais. |
| 4.2 | Professores | Manter contexto entre sessões, conversar sobre lances e acompanhar o aluno depois da abertura. |
| 4.3 | Revisão avançada | Calibrar brilhantes, grandes lances e chances perdidas. Explicar cada decisão com uma linha curta e permitir nova tentativa. |
| 4.4 | Estatísticas | Mostrar evolução por habilidade e ritmo, com diagnósticos que levem a treinos concretos. |
| 4.5 | Multiplayer | Hospedar o portal, integrar contas e amigos, testar convites entre redes e abrir partidas públicas. |
| 4.6 | Competitivo | Implementar rating por modalidade, pareamento por força e medidas de jogo limpo com revisão de casos. |
| 4.7 | Torneios | Ampliar campeonatos, oferecer Arena e suíço e aprofundar simulações históricas. |
| 4.8 | Celular | Levar jogo, revisão, treino e progresso sincronizado a Android e iOS. |

## 7. Cinco ideias para dar identidade ao Roque

1. **Professor particular permanente.** Lembrar erros recorrentes, acompanhar a evolução ao longo dos meses e propor uma sessão baseada nas partidas do aluno.
2. **Jogue como um mestre.** Assumir uma posição histórica, escolher o lance sem ver a resposta e comparar o próprio plano com a decisão real do mestre.
3. **Gêmeo digital enxadrístico.** Criar, com autorização, um adversário que reproduza os hábitos do jogador. Permitir enfrentar a própria versão de três meses atrás.
4. **Simulador de campeonatos.** Reunir participantes e regulamento, executar muitas simulações e estimar chances de classificação e desempate. Exibir as hipóteses e a incerteza.
5. **Preparação contra um adversário específico.** Usar partidas compartilhadas para estudar padrões recorrentes. Por exemplo, preparar respostas para a defesa que um irmão costuma jogar contra 1.e4.

## Como manter este documento útil

Ao lançar uma versão, registre o que foi entregue, o que foi testado e quais limites continuam valendo. Preserve a distinção entre dados observados, estimativas do motor e ideias futuras. Confira novamente as fontes oficiais antes de publicar uma nova comparação com o Chess.com.
