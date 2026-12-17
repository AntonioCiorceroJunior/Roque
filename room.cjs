const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const match = require('./match.cjs');

module.exports = async function start(address = '127.0.0.1') {
  const game=match();
  let origin;
  const hostToken = crypto.randomBytes(24).toString('hex');
  const guestToken = crypto.randomBytes(24).toString('hex');
  const tokenMap = { [hostToken]: 'host', [guestToken]: 'guest' };
  const lastActivity = { host: 0, guest: 0 };

  const server = http.createServer((req, res) => {
    if(req.headers.host!==origin.slice(7)) {res.writeHead(403);res.end();return}
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
    const pathname=req.url;

    if (req.method === 'GET') {
      if (['/', '/board.mjs', '/table.css', '/pieces.css', '/ground.css', '/lib.js','/marks.mjs','/marks.css'].includes(pathname)) {
        const assets='node_modules/@lichess-org/chessground/assets/chessground.';
        const filePath=path.join(__dirname,({'/':'table.html','/pieces.css':assets+'cburnett.css','/ground.css':assets+'base.css'})[pathname]||pathname.slice(1));
        const extname = String(path.extname(filePath)).toLowerCase();
        let contentType = 'text/html';
        if (['.js','.mjs'].includes(extname)) contentType = 'text/javascript';
        if (extname === '.css') contentType = 'text/css';

        try {
          const content = fs.readFileSync(filePath);
          res.writeHead(200, { 'Content-Type': contentType+'; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(content, 'utf-8');
        } catch (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
        }
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
      }
    } else if (req.method === 'POST' && pathname === '/sync') {
      if (req.headers.origin !== origin) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
        return;
      }

      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
        return;
      }

      const token = authHeader.slice(7);
      if (!Object.hasOwn(tokenMap,token)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
        return;
      }

      let body = '';
      req.on('data', chunk => {
        body += chunk.toString();
        if (body.length > 2048) {
          req.connection.destroy();
        }
      });

      req.on('end', () => {
        try {
          const { action, rev, move } = JSON.parse(body);
          const role = tokenMap[token];
          const opponentRole = role === 'host' ? 'guest' : 'host';
          const opponentOnline = (Date.now() - lastActivity[opponentRole]) < 8000;

          lastActivity[role]=Date.now();
          let status=200;
          if(action!=='poll'){
            try{game.act(role,action,rev,move)}catch{status=409}
          }
          const snapshot={...game.state(role),opponentOnline};
          if(role==='host')snapshot.invite=origin+'/#'+guestToken;
          res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
          res.end(JSON.stringify(snapshot));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Bad Request' }));
        }
      });
    } else {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('Method Not Allowed');
    }
  });

  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,address,()=>{origin='http://'+address+':'+server.address().port;resolve()});
  });
  return {
    host: `${origin}/#${hostToken}`,
    guest: `${origin}/#${guestToken}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    }
  };
};
