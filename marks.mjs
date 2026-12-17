export function markKings(el, fen, ending = '') {
  if (!ending) return;
  const oldMarks = el.querySelectorAll('.kingMark');
  oldMarks.forEach(mark => mark.remove());

  const [rows,] = fen.split('/');
  const orientationBlack = el.classList.contains('orientation-black');

  rows.split('').forEach((char, index) => {
    if (char >= '1' && char <= '8') {
      return;
    }
    const file = index % 8;
    const row = Math.floor(index / 8);
    const isWhite = char === 'K';
    const isBlack = char === 'k';
    if (isWhite || isBlack) {
      const mark = document.createElement('span');
      mark.classList.add('kingMark');
      mark.style.position = 'absolute';
      mark.style.left = `${(file + 0.86) * 12.5}%`;
      mark.style.top = `${(row + 0.14) * 12.5}%`;
      mark.style.transform = orientationBlack ? 'rotate(180deg)' : '';
      mark.style.zIndex = '1000';

      let svgContent = '';
      if (ending === 'w' && isWhite || ending === 'b' && isBlack) {
        svgContent = '<svg viewBox="0 0 24 24"><path d="M12 2L2 22h20L12 2z"/></svg>'; // Trophy
        mark.classList.add('win');
      } else if (ending === 'w' && isBlack || ending === 'b' && isWhite) {
        svgContent = '<svg viewBox="0 0 24 24"><path d="M12 2L2 22h20L12 2z" stroke="black" fill="none"/></svg>'; // Flag
        mark.classList.add('loss');
      } else if (ending === 'draw') {
        svgContent = '<svg viewBox="0 0 24 24"><line x1="6" y1="12" x2="18" y2="12"/><line x1="6" y1="18" x2="18" y2="18"/></svg>'; // Equal sign
        mark.classList.add('draw');
      }

      mark.innerHTML = svgContent;
      mark.title = ending === 'w' ? 'Vitória' : ending === 'b' ? 'Derrota' : 'Empate';
      el.appendChild(mark);
    }
  });
}
