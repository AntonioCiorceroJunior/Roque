# Roque

Xadrez de uso pessoal, em português, sem conta. As partidas, o rating e as lições concluídas ficam no perfil local do aplicativo. O histórico registra partidas encerradas. Fechar a janela descarta a partida em andamento.

## Como jogar

- No Mac com Apple Silicon, abra `dist/Roque-darwin-arm64/Roque.app`.
- No Windows x64, extraia o ZIP inteiro antes de abrir `Roque.exe`. Mantenha os arquivos juntos.
- Escolha adversário e cor, depois clique em **Nova partida**. Clique na peça e no destino ou arraste a peça.
- O rating começa em 800. Usar **Dica**, **Voltar** ou **Explicar com Ollama** transforma a partida em treino sem pontos. Partidas sem ajuda usam Elo com K de 32. Os números dos bots são estimativas internas. A força combina nível e profundidade do Stockfish com alguns lances aleatórios nos níveis iniciais.
- **Aprender** contém oito exercícios. As aberturas são reconhecidas pela posição, inclusive por transposição. Quando a partida sai do livro, permanece o último nome conhecido. Algumas variantes conservam o nome em inglês.
- Para explicações opcionais, rode o Ollama com um modelo de texto local. O aplicativo prefere Qwen e usa o primeiro modelo disponível se necessário. O pedido é feito ao endereço de loopback na porta 11434. A explicação pode errar. Os lances e a análise usam o Stockfish local.

## Revisão

Abra **Revisar partida** no fim do jogo ou escolha uma partida no **Histórico**. Use ← e →, Home e End. **Maior erro** e **Próximo erro** consideram seus lances. A avaliação positiva favorece as brancas. Uma unidade equivale a um peão.

O Stockfish analisa cada posição em profundidade 11. **Melhor lance** é a primeira escolha do motor. **Genial** indica um possível sacrifício entre essas escolhas, com compensação estimada. **Chance perdida** sinaliza um mate desperdiçado ou uma vantagem recém-oferecida que escapou. Os demais lances são classificados pela perda estimada em centésimos de peão.

| Perda | Classificação |
|---|---|
| 0–19 | Excelente |
| 20–49 | Bom |
| 50–99 | Imprecisão |
| 100–199 | Erro |
| 200 ou mais | Erro grave |

Essas regras são próprias e aproximadas. Uma análise mais profunda pode mudar a conclusão.

## Desenvolvimento

Com Node 22.23 ou compatível, execute `npm ci`, depois `npm start`. Use `npm test` para testar em um perfil temporário. Os comandos `npm run mac` e `npm run win` geram pacotes locais sem assinatura comercial.

O projeto usa [chess.js](https://github.com/jhlywa/chess.js), [Chessground](https://github.com/lichess-org/chessground) com peças Cburnett, [Stockfish.js](https://github.com/nmrugg/stockfish.js) e os [dados de aberturas do Lichess](https://github.com/lichess-org/chess-openings) sob CC0. O índice openings.json usa as quatro primeiras partes da FEN e inclui traduções de openings/pt.json. Código sob GPLv3. Os pacotes são para uso pessoal local.
