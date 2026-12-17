export function summary(moves, scores, results, side) {
  const sizes=[0,0,0];
  const counts = {};
  const phases = [0, 0, 0];
  let totalAccuracy = 0;
  let count = 0;

  const moveQuality = (result) => {
    if (Number.isFinite(result.expectedLoss)) {
      const expLoss = Math.max(0, Math.min(1, result.expectedLoss));
      return Math.exp(-3.5 * expLoss);
    }
    const cpLoss = Math.max(0, Number.isFinite(result.loss) ? result.loss : 0);
    return Math.exp(-Math.min(1000, cpLoss) / 300);
  };

  for (let i = 0; i < moves.length; i++) {
    const result = results[i+1];
    if(moves[i].color!==side || !result) continue;
    const phaseIndex = i < 16 ? 0 : i < 60 ? 1 : 2;
    const accuracy = Math.round(100 * moveQuality(result));

    totalAccuracy += accuracy;
    count++;
    phases[phaseIndex] += accuracy;
    sizes[phaseIndex]++;

    counts[result.label] = (counts[result.label] || 0) + 1;
  }

  const accuracy = count === 0 ? null : Math.round(totalAccuracy / count);
  phases.forEach((sum,i)=>phases[i]=sizes[i]?Math.round(sum/sizes[i]):null);

  const sample=moves.flatMap((m,i)=>m.color===side&&results[i+1]&&results[i+1].label!=='Lance de livro'?[results[i+1]]:[]);
  const quality=sample.reduce((sum,result)=>sum+moveQuality(result),0);
  const adjusted=(quality+3)/(sample.length+4);
  const rating=sample.length?Math.round((300+2300*Math.pow(adjusted,4))/10)*10:null;
  return {accuracy,phases,counts,rating,sample:sample.length,
    checks:moves.filter(m=>m.color===side&&/[+#]/.test(m.san)).length,
    captures:moves.filter(m=>m.color===side&&m.captured).length,
    count};
}

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const MATE_THRESHOLD = 9000;
const EQUAL_THRESHOLD = 20;

export function materialBalance(fen) {
  const boardPart = String(fen || '').trim().split(/\s+/)[0] || '';
  let white = 0;
  let black = 0;
  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    const val = PIECE_VALUES[lower];
    if (!val) continue;
    if (ch === lower) black += val;
    else white += val;
  }
  const diff = white - black;
  if (diff === 0) {
    return {
      white,
      black,
      diff: 0,
      value: '0',
      label: 'Igual',
      tone: 'even',
      title: `Saldo material igual (${white} × ${black} pts)`
    };
  }
  const side = diff > 0 ? 'Brancas' : 'Pretas';
  const value = diff > 0 ? `+${diff}` : String(diff);
  const abs = Math.abs(diff);
  return {
    white,
    black,
    diff,
    value,
    label: side,
    tone: diff > 0 ? 'white' : 'black',
    title: `${side} com +${abs} ${abs === 1 ? 'ponto' : 'pontos'} de material (${white} × ${black})`
  };
}

export function formatEvaluation(score, { checkmate = false, turn = 'w', draw = false } = {}) {
  if (checkmate) {
    const whiteWins = turn === 'b';
    return {
      value: 'Mate',
      shortValue: whiteWins ? 'Xeque-mate · Brancas' : 'Xeque-mate · Pretas',
      label: whiteWins ? 'Xeque-mate · Brancas' : 'Xeque-mate · Pretas',
      compact: whiteWins ? 'Xeque-mate · Brancas' : 'Xeque-mate · Pretas',
      tone: whiteWins ? 'white' : 'black',
      edge: whiteWins ? 99 : 1,
      numeric: false,
      pending: false,
      terminal: true
    };
  }

  if (draw) {
    return {
      value: '0,00',
      shortValue: '0,00',
      label: 'Empate',
      compact: '0,00 · Empate',
      tone: 'draw',
      edge: 50,
      numeric: true,
      pending: false,
      terminal: true
    };
  }

  const cp = typeof score === 'number' ? score : score?.cp;
  if (!Number.isFinite(cp)) {
    return {
      value: '—',
      shortValue: '',
      label: 'Análise pendente',
      compact: 'Análise pendente',
      tone: 'pending',
      edge: 50,
      numeric: false,
      pending: true,
      terminal: false
    };
  }

  if (Math.abs(cp) > MATE_THRESHOLD) {
    const whiteWins = cp > 0;
    return {
      value: whiteWins ? '+Mate' : '-Mate',
      shortValue: whiteWins ? '+Mate' : '-Mate',
      label: whiteWins ? 'Mate forçado · Brancas' : 'Mate forçado · Pretas',
      compact: whiteWins ? '+Mate · Brancas' : '-Mate · Pretas',
      tone: whiteWins ? 'white' : 'black',
      edge: whiteWins ? 99 : 1,
      numeric: false,
      pending: false,
      terminal: false
    };
  }

  const roundedCp = Math.round(cp);
  const absPawns = (Math.abs(roundedCp) / 100).toFixed(2).replace('.', ',');
  const value = roundedCp === 0 ? '0,00' : (roundedCp > 0 ? '+' : '-') + absPawns;
  const edge = 50 + 49 * Math.tanh(cp / 350);

  if (Math.abs(roundedCp) < EQUAL_THRESHOLD) {
    return {
      value,
      shortValue: value,
      label: 'Igualdade',
      compact: `${value} · Igualdade`,
      tone: 'even',
      edge,
      numeric: true,
      pending: false,
      terminal: false
    };
  }

  const whiteBetter = roundedCp > 0;
  return {
    value,
    shortValue: value,
    label: whiteBetter ? 'Brancas em vantagem' : 'Pretas em vantagem',
    compact: `${value} · ${whiteBetter ? 'Brancas' : 'Pretas'}`,
    tone: whiteBetter ? 'white' : 'black',
    edge,
    numeric: true,
    pending: false,
    terminal: false
  };
}

export function graph(scores, total) {
  const viewBox = '0 0 400 48';
  const preserveAspectRatio = 'none';
  const span = Math.max(1, total ?? (scores.length - 1));
  const polylinePoints = scores
    .map((score, i) => score && Number.isFinite(score.cp) ? `${400 * i / span} ${24 - 22 * Math.tanh(score.cp / 350)}` : '')
    .filter(Boolean)
    .join(' ');

  return `<svg viewBox="${viewBox}" preserveAspectRatio="${preserveAspectRatio}">
    <line x1="0" y1="24" x2="400" y2="24" stroke="gray" stroke-width="1" />
    <polyline points="${polylinePoints}" stroke="#efbe72" stroke-width="2.5" fill="none" />
  </svg>`;
}
