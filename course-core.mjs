export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function streak(days, date = new Date()) {
  const set = new Set(days);
  let d = new Date(date);
  const todayKey = dayKey(d);
  if (!set.has(todayKey)) {
    d.setDate(d.getDate() - 1);
  }
  let count = 0;
  while (set.has(dayKey(d))) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

export function dailyPuzzle(puzzles, date = new Date()) {
  const filtered = puzzles
    .filter(puzzle => {
      const [, line, rating] = puzzle;
      const ucis = line.trim().split(/\s+/);
      if (ucis.length % 2 === 0 || ucis.length > 5) return false;
      if (ucis.some(u => u.length !== 4)) return false;
      return rating <= 1600;
    });
  if (filtered.length === 0) return null;
  const utcDayIndex = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const pick = filtered[((utcDayIndex % filtered.length) + filtered.length) % filtered.length];
  const [fen, line, rating, tema] = pick;
  return {
    title: 'Desafio diário',
    fen,
    line: line.trim().split(/\s+/),
    intro: `${tema} · ${rating}`,
    hint: tema,
    explanation: 'Agora tente reconhecer o mesmo padrão com as cores invertidas.'
  };
}

function swapCase(c) {
  return c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase();
}

function mirrorRank(rank) {
  return rank.split('').map(c => /[PNBRQKpnbrqk]/.test(c) ? swapCase(c) : c).join('');
}

function mirrorCastling(castling) {
  if (castling === '-') return '-';
  const swapped = castling.split('').map(swapCase).sort((a, b) => 'KQkq'.indexOf(a) - 'KQkq'.indexOf(b)).join('');
  return swapped || '-';
}

function mirrorEp(ep) {
  if (ep === '-') return '-';
  const file = ep[0];
  const rank = parseInt(ep[1], 10);
  return file + (9 - rank);
}

function mirrorUci(uci) {
  if (uci.length < 4) return uci;
  const f1 = uci[0];
  const r1 = 9 - parseInt(uci[1], 10);
  const f2 = uci[2];
  const r2 = 9 - parseInt(uci[3], 10);
  let prom = '';
  if (uci.length === 5) {
    prom = uci[4];
  }
  return `${f1}${r1}${f2}${r2}${prom}`;
}

export function mirrorLesson(lesson) {
  const clone = JSON.parse(JSON.stringify(lesson));
  if (clone.fen) {
    const parts = clone.fen.split(' ');
    const board = parts[0].split('/').map(mirrorRank).reverse().join('/');
    const turn = parts[1] === 'w' ? 'b' : 'w';
    const castling = mirrorCastling(parts[2]);
    const ep = mirrorEp(parts[3]);
    clone.fen = [board, turn, castling, ep, parts[4], parts[5]].join(' ');
  }
  if (Array.isArray(clone.line)) {
    clone.line = clone.line.map(mirrorUci);
  }
  return clone;
}
