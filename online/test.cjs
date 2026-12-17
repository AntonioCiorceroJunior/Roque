'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createOnlineServer } = require('./server.cjs');
const { verifyPassword } = require('./security.cjs');

// PNG 1x1 válido (67 bytes) para testes de upload de avatar
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

class BrowserClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  storeCookies(resp) {
    const rawList =
      typeof resp.headers.getSetCookie === 'function'
        ? resp.headers.getSetCookie()
        : resp.headers.get('set-cookie')
          ? [resp.headers.get('set-cookie')]
          : [];
    for (const raw of rawList) {
      const parts = raw.split(';').map((p) => p.trim());
      const eq = parts[0].indexOf('=');
      if (eq <= 0) continue;
      const name = parts[0].slice(0, eq);
      const value = parts[0].slice(eq + 1);
      const maxAgePart = parts.find((p) => /^max-age=/i.test(p));
      const maxAge = maxAgePart ? Number(maxAgePart.split('=')[1]) : null;
      if (maxAge === 0 || value === '') {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async request(urlPath, { method = 'GET', body, headers = {}, includeOrigin = true, redirect = 'manual' } = {}) {
    const reqHeaders = { ...headers };
    const cookie = this.cookieHeader();
    if (cookie) reqHeaders.Cookie = cookie;

    const isMutation = method !== 'GET' && method !== 'HEAD';
    if (isMutation && includeOrigin && !reqHeaders.Origin && !reqHeaders.Referer) {
      reqHeaders.Origin = this.baseUrl;
    }

    let payload;
    if (body !== undefined) {
      if (typeof body === 'string') {
        payload = body;
      } else {
        reqHeaders['Content-Type'] = reqHeaders['Content-Type'] || 'application/json';
        payload = JSON.stringify(body);
      }
    }

    const resp = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers: reqHeaders,
      body: payload,
      redirect,
    });
    this.storeCookies(resp);

    const ct = resp.headers.get('content-type') || '';
    let data = null;
    const text = await resp.text();
    if (ct.includes('application/json') && text) {
      data = JSON.parse(text);
    }
    return { status: resp.status, headers: resp.headers, data, text };
  }
}

async function startTestServer(options = {}) {
  const instance = createOnlineServer(options);
  await new Promise((resolve) => instance.server.listen(0, '127.0.0.1', resolve));
  const addr = instance.server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { ...instance, baseUrl, port: addr.port };
}

function readFirstSseEvent(port, urlPath, cookieHeader) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const events = [];
    const waiters = [];
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method: 'GET',
        headers: { Cookie: cookieHeader, Accept: 'text/event-stream' },
      },
      (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`SSE status inesperado: ${res.statusCode}`));
          return;
        }
        res.setEncoding('utf8');

        res.on('data', (chunk) => {
          buffer += chunk;
          let idx;
          while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const rawEvt = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const dataLine = rawEvt
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (dataLine) {
              const parsed = JSON.parse(dataLine.slice(5).trim());
              if (waiters.length > 0) {
                const { resolveWait, timer } = waiters.shift();
                clearTimeout(timer);
                resolveWait(parsed);
              } else {
                events.push(parsed);
              }
            }
          }
        });

        const nextEvent = (timeoutMs = 5000) =>
          new Promise((resolveWait, rejectWait) => {
            if (events.length > 0) {
              resolveWait(events.shift());
              return;
            }
            const timer = setTimeout(() => {
              const i = waiters.findIndex((w) => w.resolveWait === resolveWait);
              if (i !== -1) waiters.splice(i, 1);
              rejectWait(new Error('Tempo limite aguardando evento SSE'));
            }, timeoutMs);
            waiters.push({ resolveWait, timer });
          });

        resolve({
          nextEvent,
          close: () => {
            while (waiters.length > 0) {
              clearTimeout(waiters.shift().timer);
            }
            req.destroy();
          },
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test('Fluxo completo: segurança, contas, perfil, Google OAuth, salas privadas, SSE, persistência e revanche', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-online-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');

  let mockOAuthProfile = { sub: 'google-sub-12345', name: 'Clara Via Google', email: 'alice' };
  const mockOAuthFetch = async (url) => {
    if (String(url).includes('/token')) {
      return { ok: true, json: async () => ({ access_token: 'mock-access-token-1' }) };
    }
    if (String(url).includes('/userinfo')) {
      return { ok: true, json: async () => mockOAuthProfile };
    }
    return { ok: false, json: async () => ({}) };
  };

  let srv = await startTestServer({
    dbPath,
    googleClientId: 'test-client-id',
    googleClientSecret: 'test-client-secret',
    oauthFetch: mockOAuthFetch,
  });

  t.after(async () => {
    if (srv) await srv.closeAll();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const alice = new BrowserClient(srv.baseUrl);
  const bob = new BrowserClient(srv.baseUrl);
  const charlie = new BrowserClient(srv.baseUrl);

  // 1. Allowlist estática e cabeçalhos de segurança
  const home = await alice.request('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /Roque Online/);
  assert.match(home.text, /rel="icon"[^>]*href="data:image\/svg\+xml,/);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.ok(home.headers.get('content-security-policy'));

  const libResp = await alice.request('/assets/lib.js');
  assert.equal(libResp.status, 200);
  const cssBase = await alice.request('/assets/chessground.base.css');
  assert.equal(cssBase.status, 200);
  const cssPieces = await alice.request('/assets/chessground.cburnett.css');
  assert.equal(cssPieces.status, 200);

  for (const blockedPath of ['/../package.json', '/package.json', '/server.cjs', '/assets/../main.cjs']) {
    const blocked = await alice.request(blockedPath);
    assert.equal(blocked.status, 404, `Caminho fora da allowlist deve retornar 404: ${blockedPath}`);
  }

  // 2. Cadastro com scrypt assíncrono, validação e cookies HttpOnly/SameSite
  const weakReg = await alice.request('/api/auth/register', {
    method: 'POST',
    body: { username: 'alice', password: '123' },
  });
  assert.equal(weakReg.status, 400);

  const regAlice = await alice.request('/api/auth/register', {
    method: 'POST',
    body: { username: 'alice', password: 'senha-forte-alice-123' },
  });
  assert.equal(regAlice.status, 201);
  assert.equal(regAlice.data.user.username, 'alice');
  assert.equal(regAlice.data.user.profileCompleted, false);

  const setCookies = regAlice.headers.getSetCookie();
  assert.ok(setCookies.some((c) => c.includes('roque_session=') && c.includes('HttpOnly') && c.includes('SameSite=Lax')));

  // Verifica hash scrypt no SQLite (N=16384, r=8, p=5; nunca senha em texto claro)
  const dbAlice = srv.db.prepare('SELECT password_hash FROM users WHERE username = ?').get('alice');
  assert.ok(dbAlice.password_hash.startsWith('scrypt$16384$8$5$'));
  assert.ok(!dbAlice.password_hash.includes('senha-forte-alice-123'));
  assert.equal(await verifyPassword('senha-forte-alice-123', dbAlice.password_hash), true);

  // Compatibilidade de verificação com hashes antigos (N=16384, r=8, p=1)
  const legacySalt = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
  const legacyKey = await new Promise((resolve, reject) => {
    crypto.scrypt('senha-legada-123', legacySalt, 64, { N: 16384, r: 8, p: 1 }, (err, key) =>
      err ? reject(err) : resolve(key)
    );
  });
  const legacyHash = `scrypt$16384$8$1$${legacySalt.toString('hex')}$${legacyKey.toString('hex')}`;
  assert.equal(await verifyPassword('senha-legada-123', legacyHash), true);
  assert.equal(await verifyPassword('senha-errada-123', legacyHash), false);

  // Usuário duplicado
  const dupReg = await bob.request('/api/auth/register', {
    method: 'POST',
    body: { username: 'ALICE', password: 'outra-senha-1234' },
  });
  assert.equal(dupReg.status, 409);

  // Cadastro Bob e Charlie
  assert.equal(
    (await bob.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'bob', password: 'senha-forte-bob-123' },
    })).status,
    201
  );
  assert.equal(
    (await charlie.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'charlie', password: 'senha-forte-charlie' },
    })).status,
    201
  );

  // 3. CSRF (origem ausente ou cruzada) e limite de corpo
  const noOrigin = await alice.request('/api/profile', {
    method: 'PUT',
    includeOrigin: false,
    body: { displayName: 'Alice', countryCode: 'BR', initialRating: 1000 },
  });
  assert.equal(noOrigin.status, 403);

  const badOrigin = await alice.request('/api/profile', {
    method: 'PUT',
    headers: { Origin: 'https://atacante.invalido' },
    body: { displayName: 'Alice', countryCode: 'BR', initialRating: 1000 },
  });
  assert.equal(badOrigin.status, 403);

  const oversized = await alice.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'x'.repeat(25_000) }),
  });
  assert.equal(oversized.status, 413);

  // 4. Perfil: rating 200..2500, foto (bloqueia SVG e spoofing), imutabilidade do rating
  const badRatingLow = await alice.request('/api/profile', {
    method: 'PUT',
    body: { displayName: 'Alice', countryCode: 'BR', initialRating: 199 },
  });
  assert.equal(badRatingLow.status, 400);

  const badRatingHigh = await alice.request('/api/profile', {
    method: 'PUT',
    body: { displayName: 'Alice', countryCode: 'BR', initialRating: 2501 },
  });
  assert.equal(badRatingHigh.status, 400);

  const svgAvatar = await alice.request('/api/profile', {
    method: 'PUT',
    body: {
      displayName: 'Alice',
      countryCode: 'BR',
      initialRating: 1200,
      avatarData: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64')}`,
    },
  });
  assert.equal(svgAvatar.status, 400);

  const spoofedPng = await alice.request('/api/profile', {
    method: 'PUT',
    body: {
      displayName: 'Alice',
      countryCode: 'BR',
      initialRating: 1200,
      avatarData: `data:image/png;base64,${Buffer.from('<svg>spoofed payload text</svg>').toString('base64')}`,
    },
  });
  assert.equal(spoofedPng.status, 400);

  // Criação válida dos perfis de Alice, Bob e Charlie
  const aliceProfile = await alice.request('/api/profile', {
    method: 'PUT',
    body: {
      displayName: 'Alice Chess',
      countryCode: 'BR',
      initialRating: 1150,
      avatarData: VALID_PNG_DATA_URL,
    },
  });
  assert.equal(aliceProfile.status, 200);
  assert.equal(aliceProfile.data.user.profileCompleted, true);
  assert.equal(aliceProfile.data.user.initialRating, 1150);
  assert.equal(aliceProfile.data.user.ratingProvisional, true);
  assert.equal(aliceProfile.data.user.countryFlag, '🇧🇷');

  // Tenta alterar o rating inicial após criar perfil -> deve bloquear!
  const alterRating = await alice.request('/api/profile', {
    method: 'PATCH',
    body: {
      displayName: 'Alice Editada',
      countryCode: 'PT',
      initialRating: 1800,
    },
  });
  assert.equal(alterRating.status, 400);

  // Editar nome e país sem alterar rating -> permitido
  const validEdit = await alice.request('/api/profile', {
    method: 'PATCH',
    body: { displayName: 'Alice Silva', countryCode: 'PT' },
  });
  assert.equal(validEdit.status, 200);
  assert.equal(validEdit.data.user.displayName, 'Alice Silva');
  assert.equal(validEdit.data.user.countryCode, 'PT');
  assert.equal(validEdit.data.user.initialRating, 1150);

  assert.equal(
    (await bob.request('/api/profile', {
      method: 'PUT',
      body: { displayName: 'Bob Martins', countryCode: 'BR', initialRating: 950 },
    })).status,
    200
  );
  assert.equal(
    (await charlie.request('/api/profile', {
      method: 'PUT',
      body: { displayName: 'Charlie Intruso', countryCode: 'US', initialRating: 1400 },
    })).status,
    200
  );

  // 5. Logout e re-login
  const oldAliceSession = alice.cookies.get('roque_session');
  assert.equal((await alice.request('/api/auth/logout', { method: 'POST', body: {} })).status, 200);
  assert.equal((await alice.request('/api/me')).status, 401);

  const wrongLogin = await alice.request('/api/auth/login', {
    method: 'POST',
    body: { username: 'alice', password: 'senha-errada' },
  });
  assert.equal(wrongLogin.status, 401);

  const relogin = await alice.request('/api/auth/login', {
    method: 'POST',
    body: { username: 'alice', password: 'senha-forte-alice-123' },
  });
  assert.equal(relogin.status, 200);
  assert.notEqual(alice.cookies.get('roque_session'), oldAliceSession);

  // 6. Google OAuth Web Server Flow: state vinculado ao navegador, uso único e sem auto-link por email
  const googleClient = new BrowserClient(srv.baseUrl);
  const oauthStart = await googleClient.request('/auth/google');
  assert.equal(oauthStart.status, 302);
  const googleAuthLoc = new URL(oauthStart.headers.get('location'));
  const oauthState = googleAuthLoc.searchParams.get('state');
  assert.ok(oauthState && oauthState.length >= 32);
  assert.equal(googleAuthLoc.searchParams.get('redirect_uri'), `${srv.baseUrl}/auth/google/callback`);
  const originalOAuthNonce = googleClient.cookies.get('roque_oauth_nonce');
  assert.ok(originalOAuthNonce);

  // Callback em outro navegador (sem cookie de vínculo) -> 400
  const attackerBrowser = new BrowserClient(srv.baseUrl);
  const hijackedCb = await attackerBrowser.request(
    `/auth/google/callback?code=mock-code&state=${encodeURIComponent(oauthState)}`,
    { headers: { Accept: 'application/json' } }
  );
  assert.equal(hijackedCb.status, 400);

  // Callback legítimo no navegador original -> 302 + sessão
  const validCb = await googleClient.request(
    `/auth/google/callback?code=mock-code&state=${encodeURIComponent(oauthState)}`
  );
  assert.equal(validCb.status, 302);
  assert.ok(googleClient.cookies.get('roque_session'));

  // Reuso do mesmo state + mesmo nonce original (replay) -> 400 (uso único)
  googleClient.cookies.set('roque_oauth_nonce', originalOAuthNonce);
  const replayCb = await googleClient.request(
    `/auth/google/callback?code=mock-code&state=${encodeURIComponent(oauthState)}`,
    { headers: { Accept: 'application/json' } }
  );
  assert.equal(replayCb.status, 400);

  // Confirma que a conta Google NÃO vinculou automaticamente com Alice mesmo com email: 'alice'
  const googleMe = await googleClient.request('/api/me');
  assert.equal(googleMe.status, 200);
  assert.equal(googleMe.data.user.hasGoogle, true);
  assert.notEqual(googleMe.data.user.id, aliceProfile.data.user.id);
  assert.equal(googleMe.data.user.username, null);

  // 7. Sala privada: criação, entrada, privacidade contra 3º usuário, validação autoritativa chess.js e SSE
  const createRoomResp = await alice.request('/api/rooms', {
    method: 'POST',
    body: { color: 'w', timeControlSec: 600, incrementSec: 0 },
  });
  assert.equal(createRoomResp.status, 201);
  const inviteToken = createRoomResp.data.room.inviteToken;
  assert.ok(inviteToken.length >= 24);
  assert.equal(createRoomResp.data.room.status, 'waiting');

  // Alice tenta entrar na própria sala -> continua waiting
  const selfJoin = await alice.request(`/api/rooms/${inviteToken}/join`, { method: 'POST', body: {} });
  assert.equal(selfJoin.status, 200);
  assert.equal(selfJoin.data.joined, false);
  assert.equal(selfJoin.data.room.status, 'waiting');

  // Bob entra na sala
  const bobJoin = await bob.request(`/api/rooms/${inviteToken}/join`, { method: 'POST', body: {} });
  assert.equal(bobJoin.status, 200);
  assert.equal(bobJoin.data.joined, true);
  assert.equal(bobJoin.data.room.status, 'active');
  assert.equal(bobJoin.data.room.myColor, 'b');

  // Charlie (3º usuário) bloqueado por privacidade/participação
  assert.equal((await charlie.request(`/api/rooms/${inviteToken}`)).status, 403);
  assert.equal((await charlie.request(`/api/rooms/${inviteToken}/join`, { method: 'POST', body: {} })).status, 403);
  assert.equal(
    (await charlie.request(`/api/rooms/${inviteToken}/move`, {
      method: 'POST',
      body: { from: 'e2', to: 'e4' },
    })).status,
    403
  );

  // Validação de turno e lance ilegal
  const wrongTurn = await bob.request(`/api/rooms/${inviteToken}/move`, {
    method: 'POST',
    body: { from: 'e7', to: 'e5' },
  });
  assert.equal(wrongTurn.status, 409);

  const illegalMove = await alice.request(`/api/rooms/${inviteToken}/move`, {
    method: 'POST',
    body: { from: 'e2', to: 'e5' },
  });
  assert.equal(illegalMove.status, 400);

  // Abre SSE para Alice e testa atualização em tempo real + Mate do Louco (Fool's Mate)
  const sse = await readFirstSseEvent(srv.port, `/api/rooms/${inviteToken}/events`, alice.cookieHeader());
  const initialSse = await sse.nextEvent();
  assert.equal(initialSse.status, 'active');

  assert.equal(
    (await alice.request(`/api/rooms/${inviteToken}/move`, { method: 'POST', body: { from: 'f2', to: 'f3' } })).status,
    200
  );
  const afterMove1 = await sse.nextEvent();
  assert.equal(afterMove1.moveCount, 1);

  assert.equal(
    (await bob.request(`/api/rooms/${inviteToken}/move`, { method: 'POST', body: { from: 'e7', to: 'e5' } })).status,
    200
  );
  const afterMove2 = await sse.nextEvent();
  assert.equal(afterMove2.moveCount, 2);
  assert.equal(afterMove2.moves[1].san, 'e5');

  assert.equal(
    (await alice.request(`/api/rooms/${inviteToken}/move`, { method: 'POST', body: { from: 'g2', to: 'g4' } })).status,
    200
  );
  const mateResp = await bob.request(`/api/rooms/${inviteToken}/move`, {
    method: 'POST',
    body: { from: 'd8', to: 'h4' },
  });
  assert.equal(mateResp.status, 200);
  assert.equal(mateResp.data.room.status, 'finished');
  assert.equal(mateResp.data.room.result, '0-1');
  assert.equal(mateResp.data.room.resultReason, 'checkmate');
  assert.equal(mateResp.data.room.winnerUserId, mateResp.data.room.black.id);
  // Rating provisório permanece inalterado
  assert.equal(mateResp.data.room.white.initialRating, 1150);
  assert.equal(mateResp.data.room.black.initialRating, 950);

  sse.close();

  // 8. Persistência real no SQLite após reinício do servidor (reconexão)
  await srv.closeAll();
  srv = await startTestServer({ dbPath });
  alice.baseUrl = srv.baseUrl;
  bob.baseUrl = srv.baseUrl;

  const aliceMeAfterRestart = await alice.request('/api/me');
  assert.equal(aliceMeAfterRestart.status, 200);
  assert.equal(aliceMeAfterRestart.data.user.displayName, 'Alice Silva');

  const persistedRoom = await alice.request(`/api/rooms/${inviteToken}`);
  assert.equal(persistedRoom.status, 200);
  assert.equal(persistedRoom.data.room.status, 'finished');
  assert.equal(persistedRoom.data.room.result, '0-1');
  assert.equal(persistedRoom.data.room.moveCount, 4);

  // 9. Desistência e Revanche com troca de cores
  const room2 = (
    await alice.request('/api/rooms', {
      method: 'POST',
      body: { color: 'w', timeControlSec: 300, incrementSec: 2 },
    })
  ).data.room;
  assert.equal((await bob.request(`/api/rooms/${room2.inviteToken}/join`, { method: 'POST', body: {} })).status, 200);
  assert.equal(
    (await alice.request(`/api/rooms/${room2.inviteToken}/move`, { method: 'POST', body: { from: 'e2', to: 'e4' } }))
      .status,
    200
  );

  const resignResp = await bob.request(`/api/rooms/${room2.inviteToken}/resign`, { method: 'POST', body: {} });
  assert.equal(resignResp.status, 200);
  assert.equal(resignResp.data.room.status, 'finished');
  assert.equal(resignResp.data.room.result, '1-0');
  assert.equal(resignResp.data.room.resultReason, 'resign');

  // Bob pede revanche; Alice aceita -> cores trocadas (Bob agora é Brancas)
  const askRematch = await bob.request(`/api/rooms/${room2.inviteToken}/rematch`, { method: 'POST', body: {} });
  assert.equal(askRematch.status, 200);
  assert.equal(askRematch.data.created, false);
  assert.ok(askRematch.data.room.rematchOfferBy);

  const acceptRematch = await alice.request(`/api/rooms/${room2.inviteToken}/rematch`, { method: 'POST', body: {} });
  assert.equal(acceptRematch.status, 200);
  assert.equal(acceptRematch.data.created, true);
  const rematchRoom = acceptRematch.data.rematchRoom;
  assert.equal(rematchRoom.status, 'active');
  assert.equal(rematchRoom.myColor, 'b'); // Alice era Brancas, agora é Pretas
  assert.equal(rematchRoom.white.displayName, 'Bob Martins');

  // Bob faz o primeiro lance da revanche como Brancas
  const rematchMove = await bob.request(`/api/rooms/${rematchRoom.inviteToken}/move`, {
    method: 'POST',
    body: { from: 'd2', to: 'd4' },
  });
  assert.equal(rematchMove.status, 200);
  assert.equal(rematchMove.data.move, 'd4');
});

test('Rate limit bloqueia força bruta no login com 429 e Retry-After', async (t) => {
  const srv = await startTestServer({
    dbPath: ':memory:',
    rateLimits: { loginIpMax: 3, loginUserMax: 3, loginWindowMs: 60_000 },
  });
  t.after(() => srv.closeAll());

  const client = new BrowserClient(srv.baseUrl);
  for (let i = 0; i < 3; i += 1) {
    const resp = await client.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'naoexiste', password: 'senha-errada-123' },
    });
    assert.equal(resp.status, 401);
  }
  const blocked = await client.request('/api/auth/login', {
    method: 'POST',
    body: { username: 'naoexiste', password: 'senha-errada-123' },
  });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
});

function rawHttpGet(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: urlPath, method: 'GET', headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        text += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('PUBLIC_URL restringe Origin exclusivamente e protege callback Google OAuth contra Host arbitrário', async (t) => {
  // 1. Sem PUBLIC_URL (loopback): rejeita Host arbitrário no OAuth
  const localSrv = await startTestServer({
    dbPath: ':memory:',
    googleClientId: 'cid',
    googleClientSecret: 'csec',
  });
  t.after(() => localSrv.closeAll());

  const spoofedConfig = await rawHttpGet(localSrv.port, '/api/config', { Host: 'atacante.invalido' });
  assert.equal(spoofedConfig.status, 200);
  assert.equal(JSON.parse(spoofedConfig.text).googleOAuthEnabled, false);

  const spoofedStart = await rawHttpGet(localSrv.port, '/auth/google', { Host: 'atacante.invalido' });
  assert.equal(spoofedStart.status, 503);

  const spoofedCb = await rawHttpGet(localSrv.port, '/auth/google/callback?code=x&state=y', {
    Host: 'atacante.invalido',
    Accept: 'application/json',
  });
  assert.equal(spoofedCb.status, 503);

  // 2. Com trustProxy sem PUBLIC_URL: bloqueia Google OAuth mesmo em loopback
  const proxiedSrv = await startTestServer({
    dbPath: ':memory:',
    trustProxy: true,
    googleClientId: 'cid',
    googleClientSecret: 'csec',
  });
  t.after(() => proxiedSrv.closeAll());

  const proxiedClient = new BrowserClient(proxiedSrv.baseUrl);
  const proxiedCfg = await proxiedClient.request('/api/config');
  assert.equal(proxiedCfg.status, 200);
  assert.equal(proxiedCfg.data.googleOAuthEnabled, false);
  const proxiedOAuth = await proxiedClient.request('/auth/google');
  assert.equal(proxiedOAuth.status, 503);

  // 3. Com PUBLIC_URL válido: Origin aceita SOMENTE PUBLIC_URL e OAuth fixa redirect_uri nele
  const publicOrigin = 'https://online.roque.example';
  const prodSrv = await startTestServer({
    dbPath: ':memory:',
    publicUrl: publicOrigin,
    googleClientId: 'cid',
    googleClientSecret: 'csec',
  });
  t.after(() => prodSrv.closeAll());

  const client = new BrowserClient(prodSrv.baseUrl);
  // Origin igual ao Host local (127.0.0.1:port) deve ser bloqueado quando PUBLIC_URL está definido
  const hostOriginBlocked = await client.request('/api/auth/login', {
    method: 'POST',
    headers: { Origin: prodSrv.baseUrl },
    body: { username: 'naoexiste', password: 'senha-qualquer-123' },
  });
  assert.equal(hostOriginBlocked.status, 403);

  // Origin igual ao PUBLIC_URL deve passar na checagem CSRF (retorna 401 de credenciais, não 403)
  const publicOriginAllowed = await client.request('/api/auth/login', {
    method: 'POST',
    headers: { Origin: publicOrigin },
    body: { username: 'naoexiste', password: 'senha-qualquer-123' },
  });
  assert.equal(publicOriginAllowed.status, 401);

  // OAuth usa exclusivamente PUBLIC_URL mesmo com Host diferente
  const prodOAuth = await rawHttpGet(prodSrv.port, '/auth/google', { Host: 'atacante.invalido' });
  assert.equal(prodOAuth.status, 302);
  const loc = new URL(prodOAuth.headers.location);
  assert.equal(loc.searchParams.get('redirect_uri'), `${publicOrigin}/auth/google/callback`);
});
