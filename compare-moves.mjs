export function compareMoves(board, played, alternative, reply, restore) {
  const bar = document.getElementById('compareMoves');
  bar.innerHTML = '';
  board.setAutoShapes([]);

  if (!alternative) return;

  const compareButton = document.createElement('button');
  compareButton.textContent = 'Comparar';
  compareButton.onclick = () => {
    preview();
    board.set({ fen: played.before, lastMove: undefined, check: false });
    document.getElementById('badge').hidden = true;
    document.querySelectorAll('#replay .kingMark').forEach(el => el.remove());
    board.setAutoShapes([
      { orig: played.from, dest: played.to, brush: 'red' },
      { orig: alternative.from, dest: alternative.to, brush: 'green' }
    ]);
    document.getElementById('line').textContent = `Antes · vermelho ${played.san} · verde ${alternative.san}`;
  };
  bar.appendChild(compareButton);

  if (reply) {
    const replyButton = document.createElement('button');
    replyButton.textContent = 'Resposta';
    replyButton.onclick = () => {
      preview();
      board.setAutoShapes([{ orig: reply.from, dest: reply.to, brush: 'red' }]);
      document.getElementById('line').textContent = `Após ${played.san} · resposta ${reply.san}`;
    };
    bar.appendChild(replyButton);
  }

  const backButton = document.createElement('button');
  backButton.textContent = 'Voltar';
  backButton.onclick = restore;
  function preview() {
    backButton.dataset.preview = 'true';
    bar.replaceChildren(backButton);
  }
}
