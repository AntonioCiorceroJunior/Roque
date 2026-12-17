const { app, BrowserWindow } = require('electron');

let mainWindow;

function createWindow () {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 850,
    minWidth: 940,
    minHeight: 720,
    title: 'Roque',
    backgroundColor: '#101c20',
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
  const host='http://127.0.0.1:11434/api/';
  const models=(await (await fetch(host+'tags')).json()).models;
  const model=(models.find(m=>m.name.startsWith('qwen'))||models[0]).name;
  const board=new (require('chess.js').Chess)(fen);
  const played=board.move(move);
  const piece={p:'peão',n:'cavalo',r:'torre',b:'bispo',k:'rei',q:'dama'}[played.piece];
  const fact=piece+' de '+played.from+' para '+played.to+(played.captured?', com captura':'')+(board.inCheck()?', com xeque':'');
  const prompt=`Como professor de xadrez em português brasileiro, explique em duas frases simples somente o lance de ${fact} recomendado pelo Stockfish na posição FEN ${fen}. Últimos lances: ${moves}. Não invente movimentos de outras peças. Na abertura e2e4 o peão controla d5 e f5, libera diagonais do bispo e da dama e não desenvolve cavalo. Use essa explicação apenas se for o primeiro lance e2e4.`;
  const res=await fetch(host+'generate',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(150000),
    body:JSON.stringify({model,prompt,stream:false,options:{temperature:0.2,num_ctx:8192,num_predict:120}})});
  if(!res.ok) throw Error('Ollama');
  const answer=(await res.json()).response;
  return 'IA local · '+fact+'. '+answer;
});
