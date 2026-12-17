export async function best(fen, level = 20, depth = 12, analysis = false) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./node_modules/stockfish/src/stockfish-17.1-lite-single-03e3232.js');
    let cp = 0;
    let timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error('Timeout'));
    }, 10000);

    worker.onmessage = (event) => {
      const message = event.data.trim();
      const score = message.match(/\bscore (cp|mate) (-?\d+)/);
      if(score) {
        const n = Number(score[2]);
        cp = (fen.split(' ')[1]==='w'?1:-1) * (score[1]==='cp'?n:Math.sign(n)*(10000-Math.abs(n)));
      }
      if (message === 'uciok') {
        worker.postMessage(`setoption name Skill Level value ${level}`);
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${depth}`);
      } else if (message.startsWith('bestmove')) {
        clearTimeout(timeout);
        worker.terminate();
        const move=message.split(' ')[1];
        resolve(analysis?{move,cp}:move);
      }
    };

    worker.onerror = (error) => {
      clearTimeout(timeout);
      worker.terminate();
      reject(error);
    };

    worker.postMessage('uci');
  });
}
