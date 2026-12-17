import { predict } from './ai/human.js';

export async function choose(game, profile, rating) {
  const [name, elo, skill, depth, randomChance, style, temperature] = profile;
  const map = await predict(game.fen(), game.history({ verbose: true }).slice(-7).map(m => m.before), elo, rating);
  const moves = game.moves({ verbose: true });
  const weights=moves.map(m=>{
    const boost=[false,/[+#]/.test(m.san),m.captured,/^[de][45]$/.test(m.to),
      (!m.captured && 'nb'.includes(m.piece))||m.san.startsWith('O-O')][style];
    return Math.pow(map.get(m.lan)||0,1/temperature)*(boost?2.6:1);
  });

  if (weights.every(w => w <= 0)) {
    throw new Error("No positive weights");
  }

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const random = Math.random() * totalWeight;
  let cumulativeWeight = 0;

  for (let i = 0; i < moves.length; i++) {
    cumulativeWeight += weights[i];
    if (random < cumulativeWeight) {
      return moves[i].lan;
    }
  }

  throw new Error("Failed to choose a move");
}
