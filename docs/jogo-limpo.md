# Jogo Limpo no Roque (Proposta Futura)

> **Status:** informativo. Nenhuma ferramenta de detecção de assistência externa está integrada ao Roque nesta versão.

## 1. Validação de regras vs. detecção de assistência externa

É importante separar duas camadas distintas de integridade:

- **Validação de regras no servidor:** garante o cumprimento das regras do xadrez e da partida (turnos, legalidade dos lances, relógio autoritativo e consistência do estado). Isso bloqueia adulterações técnicas, mas não identifica ajuda externa.
- **Detecção de assistência externa:** busca indícios de uso de motores (engines) ou apoio fora do aplicativo. É um problema estatístico sujeito a falsos positivos (ex.: aberturas decoradas, partidas táticas curtas) e **não está implementado**.

## 2. Princípios para uma proposta futura

- **Sem acusações automáticas:** qualquer indicador futuro serviria apenas como triagem técnica auxiliar, nunca como veredito, banimento automático ou exposição pública de jogadores.
- **Privacidade em primeiro lugar:** o Roque não deve inspecionar processos do sistema, tela ou navegador do usuário. Uma eventual análise futura usaria apenas dados da própria partida (lances em PGN e tempos por lance), com aviso transparente.

## 3. Recomendação para grupos pequenos

Em grupos pequenos (amigos, escolas ou clubes locais), modelos estatísticos e de aprendizado de máquina sofrem com amostras reduzidas e alto custo de infraestrutura. Para esse cenário, a abordagem recomendada é:

- Manter validação rigorosa das regras no servidor e histórico claro das partidas (PGN).
- Adotar um código de conduta simples, diálogo aberto e revisão humana consensual em caso de dúvida.
- Avaliar ferramentas automatizadas apenas se a base de jogadores e partidas crescer de forma relevante.

## 4. Rating autodeclarado

Qualquer rating autodeclarado pelo jogador tem caráter **provisório**, sem valor oficial FIDE ou de federações. Ele serve apenas como referência inicial amigável e será reavaliado em etapas futuras do projeto.

## 5. Referências pesquisadas (não integradas)

Os projetos abaixo foram estudados como referência conceitual e **não estão integrados** ao Roque:

- [OpenChessAnticheat](https://github.com/tyler-ungerman/OpenChessAnticheat) (MIT): realiza triagem estatística pós-partida combinando Stockfish e tempos de lance; não estima probabilidade de trapaça. Por padrão, [`validation.py`](https://github.com/tyler-ungerman/OpenChessAnticheat/blob/HEAD/backend/src/detectors/validation.py) exige 99 contas de controle para estimar a cauda empírica.
- [Irwin](https://github.com/lichess-org/irwin) (AGPL-3.0): utiliza MongoDB, Stockfish e TensorFlow; requer centenas de jogadores se treinado do zero.
- [Kaladin](https://github.com/lichess-org/kaladin) (AGPL-3.0): requer dados do Lichess Insights, MongoDB, Docker e Keras/TensorFlow.

Além da carga operacional e da necessidade de grandes bases de dados, projetos sob AGPL-3.0 exigem avaliação cuidadosa de licença antes de qualquer adoção futura.
