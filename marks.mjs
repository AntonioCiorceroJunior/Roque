export function markKings(el, fen, ending = '') {

  const oldMarks = el.querySelectorAll('.kingMark');
  oldMarks.forEach(mark => mark.remove());

  if (!ending) return;
  const rows=fen.split(' ')[0].replaceAll('/','').replace(/[1-8]/g,n=>'.'.repeat(+n));
  const orientationBlack = el.classList.contains('orientation-black');

  rows.split('').forEach((char, index) => {
    if (char >= '1' && char <= '8') {
      return;
    }
    const file = orientationBlack?7-index%8:index%8;
    const row = orientationBlack?7-Math.floor(index/8):Math.floor(index/8);
    const isWhite = char === 'K';
    const isBlack = char === 'k';
    if (isWhite || isBlack) {
      const mark = document.createElement('span');
      mark.classList.add('kingMark');
      mark.style.position = 'absolute';
      mark.style.left = `${(file + 0.86) * 12.5}%`;
      mark.style.top = `${(row + 0.14) * 12.5}%`;
      mark.dataset.king=isWhite?'w':'b';
      mark.style.zIndex = '1000';

      let svgContent = '';
      if (ending === 'w' && isWhite || ending === 'b' && isBlack) {
        svgContent = '<svg aria-hidden="true" class="lucide lucide-trophy" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2" /> <path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2" /> <path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3" /> <path d="M4 22h16" /> <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" /> <path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" /> </svg>';
        mark.classList.add('win');
      } else if (ending === 'w' && isBlack || ending === 'b' && isWhite) {
        svgContent = '<svg aria-hidden="true" class="lucide lucide-flag" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528" /> </svg>';
        mark.classList.add('loss');
      } else if (ending === 'draw') {
        svgContent = '<svg aria-hidden="true" class="lucide lucide-equal" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <line x1="5" x2="19" y1="9" y2="9" /> <line x1="5" x2="19" y1="15" y2="15" /> </svg>';
        mark.classList.add('draw');
      }

      mark.innerHTML = svgContent;
      mark.title = ending==='draw'?'Empate':mark.classList.contains('win')?'Vitória':'Derrota';
      el.appendChild(mark);
    }
  });
}
