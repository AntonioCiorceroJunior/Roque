# Roque

Xadrez de uso pessoal, em português, sem conta. As partidas, o rating e as lições concluídas ficam no perfil local do aplicativo. O histórico registra partidas encerradas. Fechar a janela descarta a partida em andamento.

## Como jogar

- No Mac com Apple Silicon, abra `dist/v2/Roque-darwin-arm64/Roque.app`.
- No Windows x64, extraia o ZIP inteiro antes de abrir `Roque.exe`. Mantenha os arquivos juntos.
- Escolha adversário e cor, depois clique em **Nova partida**. Clique na peça e no destino ou arraste a peça.
- O rating começa em 800. Usar **Dica**, **Voltar** ou **Explicar com Ollama** transforma a partida em treino sem pontos. Partidas sem ajuda usam Elo com K de 32. Os números dos bots são estimativas internas. Os cinco primeiros perfis usam Stockfish. Outros 48 usam Maia-3 com preferências de jogo. Perfis iniciantes também fazem lances aleatórios.
- **Aprender** contém oito exercícios. As aberturas são reconhecidas pela posição, inclusive por transposição. Quando a partida sai do livro, permanece o último nome conhecido. Algumas variantes conservam o nome em inglês.
- Para explicações opcionais, rode o Ollama com um modelo de texto local. O aplicativo prefere Qwen e usa o primeiro modelo disponível se necessário. O pedido é feito ao endereço de loopback na porta 11434. A explicação pode errar. Os lances e a análise usam o Stockfish local.

## Treino na versão 2

- **Aberturas** busca por nome ou ECO em 3.732 linhas para praticar com qualquer cor. Cada exercício acompanha uma sequência específica. Uma alternativa pode ser válida mesmo quando o treino pede outra resposta.
- **Táticas** seleciona entre 7.568 exercícios do [Lichess](https://database.lichess.org/#puzzles), sob CC0. A pontuação tática começa em 600. Resolver sem ajuda vale 10 pontos. Resolver com dica ou após errar desconta 5.
- **Meus erros** guarda até 250 posições de revisões concluídas. Resolver uma posição de primeira sem dicas a remove da fila. Uma nova revisão da mesma partida pode incluí-la novamente.
- Escolha o adversário, a cor e o relógio e clique em **Nova partida**. O relógio continua durante consultas. As opções de som e de cores ficam no topo.

## Revisão

Abra **Revisar partida** no fim do jogo ou escolha uma partida no **Histórico**. Use ← e →, Home e End. **Maior erro** e **Próximo erro** consideram seus lances. A avaliação positiva favorece as brancas. Uma unidade equivale a um peão.

O gráfico permite ir diretamente a um lance. A precisão é a média dos valores arredondados de 100 × exp(−perda/300), com perda limitada a 1.000 centésimos. Início, meio e fim usam os intervalos de lances individuais 1–16, 17–60 e 61 em diante. Este indicador é aproximado. As estatísticas de precisão consideram revisões completas.

O Stockfish analisa cada posição em profundidade 11. O Roque compara as duas primeiras opções para detectar um grande lance. Uma transição reconhecida no repertório com perda menor que 50 pode receber a classificação de livro. **Melhor lance** é a primeira escolha do motor. **Genial** indica um possível sacrifício entre essas escolhas, com compensação estimada. **Chance perdida** sinaliza um mate desperdiçado ou uma vantagem recém-oferecida que escapou. Os demais lances são classificados pela perda estimada em centésimos de peão.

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

### Motor de comportamento humano

A pasta ai contém o modelo Maia-3 5M e o runtime WebAssembly para uso local. O modelo já vem no pacote [maia3-js](https://www.npmjs.com/package/maia3-js). O wrapper de inferência é gerado de human.mjs via esbuild usando o alias onnxruntime-web/wasm. Consulte [Maia-3](https://github.com/CSSLab/maia3) e as licenças em ai antes de qualquer distribuição. Os perfis não têm equivalência garantida com ratings de plataformas de terceiros.

Os pacotes da versão 2 ficam em dist/v2. O app não inclui servidor e não publica partidas na internet.

## Roque 2.1 · Amigos

Os pacotes novos ficam em `dist/v2.1`. O modo de bots continua offline. Apenas **Amigos → Abrir sala** inicia o servidor temporário.

1. Na mesma rede privada, selecione o IP do computador ligado ao Wi-Fi. Para testar com um segundo navegador no próprio computador, escolha **Só neste computador**.
2. Clique em **Copiar convite** e compartilhe o link completo em privado. A outra pessoa pode abrir pelo navegador, sem instalar o app. Não compartilhe o endereço da janela do anfitrião.
3. O anfitrião começa de brancas. Após o resultado, ambos podem pedir revanche para trocar as cores.

Quem possui o convite controla a mesma vaga de convidado. O link também permite voltar à partida enquanto a janela do anfitrião continuar aberta. A conexão HTTP local não tem criptografia. Use uma rede confiável, sem redirecionar portas para a internet. Redes de visitantes podem bloquear conexões entre aparelhos.

A sala não usa relógio, dicas, histórico permanente ou ranking. Fechar a janela da sala encerra o servidor e apaga a partida. Não há publicação automática nem integração com Discord.
