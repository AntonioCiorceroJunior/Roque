export function summary(moves, scores, results, side) {
  const sizes=[0,0,0];
  const counts = {};
  const phases = [0, 0, 0];
  let totalAccuracy = 0;
  let count = 0;

  for (let i = 0; i < moves.length; i++) {
    const result = results[i+1];
    if(moves[i].color!==side || !result) continue;
    const phaseIndex = i < 16 ? 0 : i < 60 ? 1 : 2;
    const accuracy = result ? Math.round(100 * Math.exp(-Math.min(1000, result.loss) / 300)) : null;

    if (accuracy !== null) {
      totalAccuracy += accuracy;
      count++;
      phases[phaseIndex] += accuracy;
      sizes[phaseIndex]++;
    }

    counts[result ? result.label : 'null'] = (counts[result ? result.label : 'null'] || 0) + 1;
  }

  const accuracy = count === 0 ? null : Math.round(totalAccuracy / count);
  phases.forEach((sum,i)=>phases[i]=sizes[i]?Math.round(sum/sizes[i]):null);

  const sample=moves.flatMap((m,i)=>m.color===side&&results[i+1]&&results[i+1].label!=='Lance de livro'?[results[i+1].loss]:[]);
  const quality=sample.reduce((sum,loss)=>sum+Math.exp(-Math.min(1000,loss)/300),0);
  const adjusted=(quality+3)/(sample.length+4);
  const rating=sample.length?Math.round((300+2300*Math.pow(adjusted,4))/10)*10:null;
  return {accuracy,phases,counts,rating,sample:sample.length,
    checks:moves.filter(m=>m.color===side&&/[+#]/.test(m.san)).length,
    captures:moves.filter(m=>m.color===side&&m.captured).length,
    count};
}

export function graph(scores) {
  const viewBox = '0 0 400 48';
  const preserveAspectRatio = 'none';
  const polylinePoints = scores.map((score, i) => `${400*i/Math.max(1,scores.length-1)} ${24 - 22 * Math.tanh(score.cp / 350)}`).join(' ');
  const horizontalLine = '0 24 400 24';

  return `<svg viewBox="${viewBox}" preserveAspectRatio="${preserveAspectRatio}">
    <polyline points="${polylinePoints}" stroke="#efbe72" stroke-width="2.5" fill="none" />
    <line x1="0" y1="24" x2="400" y2="24" stroke="gray" stroke-width="1" />
  </svg>`;
}
