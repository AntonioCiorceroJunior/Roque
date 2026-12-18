const fs = require('fs/promises');

const { unzipSync } = require('fflate');

const MONTHS = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
const URL = 'https://ratings.fide.com/download/standard_rating_list.zip';
const MAX_AGE = 12 * 60 * 60 * 1000;
const MIN_COVERAGE = 0.85;

function parseList(text, ids) {
  const lines = text.split(/\r?\n/);
  if (!lines.length) throw new Error('Empty file');
  const hdr = lines[0].trim().match(/\b([A-Z]{3})(\d{2})\b/);
  if (!hdr || !MONTHS[hdr[1]]) throw new Error('Invalid header');
  const period = `${MONTHS[hdr[1]]}/20${hdr[2]}`;

  const players = [];
  for (let i = 1; i < lines.length; i++) {
    const s = lines[i];
    if (s.length < 133) continue;
    const id = s.slice(0, 15).trim();
    if (!/^\d+$/.test(id)) continue;
    const rating = Number(s.slice(113, 119));
    if (!Number.isFinite(rating) || rating === 0) continue;
    const inactive = s.slice(132).includes('i');
    const sex = s.slice(80, 84).trim();
    players.push({ id, rating, inactive, sex, line: i });
  }
  if (!players.length) throw new Error('No valid players');

  players.sort((a, b) => b.rating - a.rating);

  let rank = 0, womenRank = 0;
  const ratings = {};
  for (const p of players) {
    if (!p.inactive) rank++;
    const wr = (!p.inactive && p.sex === 'F') ? ++womenRank : null;
    if (ids && !ids.has(p.id)) continue;
    ratings[p.id] = { rating: p.rating, rank: p.inactive ? null : rank, womenRank: wr };
  }
  return { period, ratings, checked: Date.now() };
}

async function refresh(cacheFile, ids, force = false) {
  let cached = null;
  try {
    const raw = await fs.readFile(cacheFile, 'utf8');
    cached = JSON.parse(raw);
    if (!force && cached.checked && Date.now() - cached.checked < MAX_AGE) return cached;
  } catch {}

  let txt = null;
  try {
    const res = await fetch(URL, { signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const zip = unzipSync(buf, {filter: f => f.name.endsWith('.txt') && f.originalSize < 140 * 1024 * 1024});
    for (const name of Object.keys(zip)) {
      if (name.endsWith('.txt') && zip[name].length < 140 * 1024 * 1024) {
        txt = new TextDecoder("latin1").decode(zip[name]);
        break;
      }
    }
    if (!txt) throw new Error('No .txt in zip');
  } catch (e) {
    return cached;
  }

  let parsed;
  try {
    parsed = parseList(txt, ids);
  } catch {
    return cached;
  }

  if (ids && ids.size) {
    const found = Object.keys(parsed.ratings).filter(id => ids.has(id)).length;
    if (found / ids.size < MIN_COVERAGE) return cached;
  }

  const key = p => p.split('/').reverse().join('');
  if (cached?.period && key(cached.period) > key(parsed.period)) return cached;
  const tmp = cacheFile + '.tmp';
  try {
    await fs.writeFile(tmp, JSON.stringify(parsed), 'utf8');
    await fs.rename(tmp, cacheFile);
    return parsed;
  } catch {
    try { await fs.unlink(tmp); } catch {}
    return cached;
  }
}

module.exports = { parseList, refresh };

const {parentPort,workerData} = require('node:worker_threads');
if (parentPort && workerData?.cacheFile) {
  const ids = new Set(Object.keys(require('./fide-snapshot.json').ratings));
  refresh(workerData.cacheFile,ids).then(data => parentPort.postMessage(data));
}
