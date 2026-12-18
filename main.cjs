const { app, BrowserWindow, ipcMain, shell } = require('electron');

let mainWindow;

function createWindow () {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 850,
    minWidth: 940,
    minHeight: 720,
    title: 'Roque',
    backgroundColor: '#16191c',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: require('path').join(__dirname,'preload.cjs')
    }
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('closed', function () {
    mainWindow = null;
  });

  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  mainWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
}

app.on('ready', createWindow);

app.on('window-all-closed', function () {
    app.quit();
});

app.on('activate', function () {
  if (mainWindow === null) {
    createWindow();
  }
});

if(!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

require('electron').ipcMain.handle('explain', async (_,fen,moves,move)=>{
  const board=new (require('chess.js').Chess)(fen);
  const played=board.move(move);
  const pieces={p:'peão',n:'cavalo',r:'torre',b:'bispo',k:'rei',q:'dama'};
  const piece=pieces[played.piece]||'peça';
  const center=typeof board.attackers==='function'
    ? ['d4','e4','d5','e5'].filter(square=>board.attackers(square,played.color).includes(played.to))
    : [];
  const centerText=center.length>1?center.slice(0,-1).join(', ')+' e '+center[center.length-1]:center[0];
  const parts=[piece[0].toUpperCase()+piece.slice(1)+' de '+played.from+' para '+played.to];
  if(played.captured) parts.push('com captura de '+(pieces[played.captured]||'peça'));
  if(board.inCheck()) parts.push('com xeque');
  if(center.length) parts.push('controlando '+(center.length>1?'as casas centrais ':'a casa central ')+centerText);
  const fact=parts.join(', ');
  const host='http://127.0.0.1:11434/api/';
  const models=(await (await fetch(host+'tags')).json()).models;
  const model=(models.find(m=>m.name.startsWith('qwen'))||models[0]).name;
  const prompt=`Você é um professor de xadrez para iniciantes. Fato verificado do lance das ${played.color==='w'?'brancas':'pretas'}: ${fact}. Escreva apenas uma frase simples em português brasileiro explicando o conceito desse lance para um iniciante, sem repetir o lance, sem inventar fatos, sem citar outras peças ou casas e sem avaliar se é o melhor lance.`;
  const res=await fetch(host+'generate',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(150000),
    body:JSON.stringify({model,prompt,stream:false,options:{temperature:0.2,num_ctx:8192,num_predict:120}})});
  if(!res.ok) throw Error('Ollama');
  const answer=String((await res.json())?.response||'').replace(/\s+/g,' ').trim();
  return 'IA local · '+fact+(answer?'. '+answer:'.');
});

let tableWindow,opening=false;
const addresses=()=>Object.values(require('node:os').networkInterfaces()).flat().filter(i=>!i.internal&&i.family==='IPv4'&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i=>i.address);
ipcMain.handle('networks',e=>e.sender===mainWindow?.webContents?addresses():[]);
ipcMain.handle('table',async(e,address)=>{
  if(e.sender!==mainWindow?.webContents || opening)return false;
  if(tableWindow){tableWindow.focus();return true}
  if(!addresses().includes(address)&&address!=='127.0.0.1')return false;
  opening=true;
  try{return await openTable(address)}finally{opening=false}
});
async function openTable(address){
  const room=await require('./room.cjs')(address);
  const win=tableWindow=new BrowserWindow({title:'Roque · Sala privada',width:1110,height:810,autoHideMenuBar:true,webPreferences:{partition:'roque-table',sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((wc,permission,callback)=>callback(false));
  win.on('closed',()=>{room.close();tableWindow=null});
  try{await win.loadURL(room.host);return true}
  catch{win.destroy();return false}
}

const LOOPBACK_ONLINE_URL = 'http://127.0.0.1:8787';

function validateHttpsPortalUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) return null;
  let parsed;
  try { parsed = new URL(trimmed); } catch { return null; }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname || parsed.hostname === '0.0.0.0') return null;
  return parsed.href;
}

function getConfiguredEnvOnlineUrl() {
  const raw = typeof process.env.ROQUE_ONLINE_URL === 'string' ? process.env.ROQUE_ONLINE_URL.trim() : '';
  if (!raw) return { raw: '', url: null, invalid: false };
  const httpsUrl = validateHttpsPortalUrl(raw);
  if (httpsUrl) return { raw, url: httpsUrl, invalid: false };
  return { raw, url: null, invalid: true };
}

async function probeLoopbackOnline(timeoutMs = 500) {
  try {
    await fetch(LOOPBACK_ONLINE_URL + '/', {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs)
    });
    return true;
  } catch {
    return false;
  }
}

ipcMain.handle('online:status', async (e) => {
  if (e.sender !== mainWindow?.webContents) return null;
  const env = getConfiguredEnvOnlineUrl();
  const loopbackActive = await probeLoopbackOnline(400);
  return {
    configured: Boolean(env.url),
    envUrl: env.url,
    envInvalid: env.invalid,
    loopbackUrl: LOOPBACK_ONLINE_URL,
    loopbackActive
  };
});

ipcMain.handle('online:open-env', async (e) => {
  if (e.sender !== mainWindow?.webContents) return { ok: false, error: 'Origem não autorizada.' };
  const env = getConfiguredEnvOnlineUrl();
  if (!env.url) {
    return {
      ok: false,
      error: env.invalid
        ? 'ROQUE_ONLINE_URL precisa ser um endereço HTTPS válido (sem usuário ou senha na URL).'
        : 'ROQUE_ONLINE_URL não está configurada.'
    };
  }
  try {
    await shell.openExternal(env.url);
    return { ok: true, url: env.url };
  } catch {
    return { ok: false, error: 'Não foi possível abrir o navegador padrão.' };
  }
});

ipcMain.handle('online:open-loopback', async (e) => {
  if (e.sender !== mainWindow?.webContents) return { ok: false, error: 'Origem não autorizada.' };
  const active = await probeLoopbackOnline(900);
  if (!active) {
    return {
      ok: false,
      offline: true,
      error: 'O servidor separado não está rodando em http://127.0.0.1:8787. Execute "npm run online" em um terminal e tente novamente.'
    };
  }
  try {
    await shell.openExternal(LOOPBACK_ONLINE_URL);
    return { ok: true, url: LOOPBACK_ONLINE_URL };
  } catch {
    return { ok: false, error: 'Não foi possível abrir o navegador padrão.' };
  }
});

ipcMain.handle('online:open-host', async (e, candidate) => {
  if (e.sender !== mainWindow?.webContents) return { ok: false, error: 'Origem não autorizada.' };
  const safeUrl = validateHttpsPortalUrl(candidate);
  if (!safeUrl) {
    return {
      ok: false,
      error: 'Informe um endereço HTTPS completo e válido do servidor do anfitrião (ex.: https://xadrez.exemplo.com).'
    };
  }
  try {
    await shell.openExternal(safeUrl);
    return { ok: true, url: safeUrl };
  } catch {
    return { ok: false, error: 'Não foi possível abrir o navegador padrão.' };
  }
});

let ratingJob;
ipcMain.handle('fide:latest', e => {
  if (e.sender !== mainWindow?.webContents) return null;
  return ratingJob ??= new Promise(resolve => {
    const cacheFile = require('node:path').join(app.getPath('userData'), 'fide-current.json');
    const worker = new (require('node:worker_threads').Worker)(require.resolve('./fide-sync.cjs'), {workerData:{cacheFile}});
    worker.once('message', resolve);
    worker.once('error', () => resolve(null));
    worker.once('exit', () => resolve(null));
  }).finally(() => { ratingJob = null; });
});
