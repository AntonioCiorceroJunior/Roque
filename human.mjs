import { Maia3 } from 'maia3-js/web';

let maiaPromise;

export async function predict(fen, priorFens, selfElo, oppoElo) {
  if (!maiaPromise) {
    maiaPromise = (async () => {
      const modelBytes = await (await fetch('./ai/maia3_5m.onnx')).arrayBuffer();
      const maia = new Maia3({ modelBytes, numThreads: 1, wasmPaths: new URL('./ai/', document.baseURI).href });
      await maia.load();
      return maia;
    })();
  }
  const maia = await maiaPromise;
  return (await maia.predict({ fen, priorFens, selfElo, oppoElo })).moves;
}
