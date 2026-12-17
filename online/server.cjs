'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { openDatabase } = require('./db.cjs');
const { getCountry, isValidCountryCode, normalizeCountryCode } = require('./countries.cjs');
const {
  MAX_AVATAR_BYTES,
  randomToken,
  sha256Hex,
  hashPassword,
  verifyPassword,
  parseCookies,
  serializeCookie,
  parsePublicUrl,
  isLoopbackAddress,
  getValidatedLoopbackOrigin,
  isSecureRequest,
  getClientIp,
  validateCsrfOrigin,
  readJsonBody,
  SlidingRateLimiter,
  validateUsername,
  validatePassword,
  validateDisplayName,
  validateInitialRating,
  validateAvatarDataUrl,
  sanitizeRedirectPath,
} = require('./security.cjs');
const {
  createRoom,
  getRoomByToken,
  joinRoom,
  makeMove,
  resignRoom,
  handleDrawAction,
  handleRematch,
  applyTimeoutIfExpired,
  serializeRoomForUser,
  listUserRooms,
  getParticipantColor,
} = require('./chess-rooms.cjs');
const { getUserStats } = require('./stats.cjs');

const SESSION_COOKIE = 'roque_session';
const OAUTH_NONCE_COOKIE = 'roque_oauth_nonce';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 dias
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const ROOM_TOKEN_RE = /^[A-Za-z0-9_-]{16,80}$/;

const REPO_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(__dirname, 'public');

// Allowlist explícita de arquivos estáticos (sem travessia de diretórios)
const STATIC_ALLOWLIST = new Map([
  [
    '/assets/lib.js',
    {
      filePath: path.join(REPO_ROOT, 'lib.js'),
      contentType: 'application/javascript; charset=utf-8',
      cacheControl: 'public, max-age=3600',
    },
  ],
  [
    '/assets/chessground.base.css',
    {
      filePath: path.join(REPO_ROOT, 'node_modules', '@lichess-org', 'chessground', 'assets', 'chessground.base.css'),
      contentType: 'text/css; charset=utf-8',
      cacheControl: 'public, max-age=86400',
    },
  ],
  [
    '/assets/chessground.cburnett.css',
    {
      filePath: path.join(REPO_ROOT, 'node_modules', '@lichess-org', 'chessground', 'assets', 'chessground.cburnett.css'),
      contentType: 'text/css; charset=utf-8',
      cacheControl: 'public, max-age=86400',
    },
  ],
  [
    '/public/app.css',
    {
      filePath: path.join(PUBLIC_DIR, 'app.css'),
      contentType: 'text/css; charset=utf-8',
      cacheControl: 'no-cache',
    },
  ],
  [
    '/public/app.mjs',
    {
      filePath: path.join(PUBLIC_DIR, 'app.mjs'),
      contentType: 'application/javascript; charset=utf-8',
      cacheControl: 'no-cache',
    },
  ],
  [
    '/public/countries.mjs',
    {
      filePath: path.join(PUBLIC_DIR, 'countries.mjs'),
      contentType: 'application/javascript; charset=utf-8',
      cacheControl: 'no-cache',
    },
  ],
  [
    '/public/avatar.mjs',
    {
      filePath: path.join(PUBLIC_DIR, 'avatar.mjs'),
      contentType: 'application/javascript; charset=utf-8',
      cacheControl: 'no-cache',
    },
  ],
  [
    '/public/board.mjs',
    {
      filePath: path.join(PUBLIC_DIR, 'board.mjs'),
      contentType: 'application/javascript; charset=utf-8',
      cacheControl: 'no-cache',
    },
  ],
]);

const INDEX_HTML_PATH = path.join(PUBLIC_DIR, 'index.html');
const FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2064%2064%27%3E%3Crect%20width%3D%2764%27%20height%3D%2764%27%20rx%3D%2714%27%20fill%3D%27%231f2429%27%2F%3E%3Cpath%20d%3D%27M18%2014h6v6h5v-6h6v6h5v-6h6v13l-5%204v14l5%205v4H18v-4l5-5V31l-5-4V14z%27%20fill%3D%27%23b7db7c%27%2F%3E%3C%2Fsvg%3E";

// Hash fictício para equalizar tempo quando usuário não existe no login
const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$5$000102030405060708090a0b0c0d0e0f$000102030405060708090a0b0c0d0e0f000102030405060708090a0b0c0d0e0f000102030405060708090a0b0c0d0e0f000102030405060708090a0b0c0d0e0f';

function applySecurityHeaders(res, isApiOrAuth = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  if (isApiOrAuth) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  applySecurityHeaders(res, true);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.end(body);
}

function sendHtmlError(res, statusCode, title, message, extraHeaders = {}) {
  applySecurityHeaders(res, true);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  res.statusCode = statusCode;
  res.end(
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(
      title
    )} · Roque Online</title><link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}"><link rel="stylesheet" href="/public/app.css"></head><body><main class="error-page"><section class="card"><h1>${esc(
      title
    )}</h1><p>${esc(message)}</p><a class="btn primary" href="/">Voltar para o Roque Online</a></section></main></body></html>`
  );
}

function serializeSelfUser(row) {
  if (!row) return null;
  const country = getCountry(row.country_code);
  return {
    id: row.id,
    username: row.username || null,
    hasGoogle: Boolean(row.google_sub),
    displayName: row.display_name || null,
    countryCode: country ? country.code : null,
    countryName: country ? country.name : null,
    countryFlag: country ? country.flag : '',
    avatarData: row.avatar_data || null,
    initialRating: row.initial_rating ?? null,
    ratingProvisional: Boolean(row.rating_provisional),
    profileCompleted: Boolean(row.profile_completed),
    profileCreatedAt: row.profile_created_at || null,
  };
}

function createOnlineServer(options = {}) {
  const dbPath = options.dbPath ?? process.env.ROQUE_ONLINE_DB;
  const { db, purgeExpired } = openDatabase(dbPath);

  const rawPublicUrl = (options.publicUrl ?? process.env.PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  const parsedPublicUrl = parsePublicUrl(rawPublicUrl);
  const publicUrl = parsedPublicUrl ? parsedPublicUrl.baseUrl : '';
  const trustProxy =
    options.trustProxy !== undefined
      ? Boolean(options.trustProxy)
      : process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true';

  let forceSecureCookie;
  if (options.forceSecureCookie !== undefined) {
    forceSecureCookie = Boolean(options.forceSecureCookie);
  } else if (process.env.COOKIE_SECURE === '1' || process.env.COOKIE_SECURE === 'true') {
    forceSecureCookie = true;
  } else if (process.env.COOKIE_SECURE === '0' || process.env.COOKIE_SECURE === 'false') {
    forceSecureCookie = false;
  }

  const googleClientId = (options.googleClientId ?? process.env.GOOGLE_CLIENT_ID ?? '').trim();
  const googleClientSecret = (options.googleClientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? '').trim();
  const googleCredentialsConfigured = Boolean(googleClientId && googleClientSecret);

  const oauthAuthUrl = options.oauthAuthUrl || 'https://accounts.google.com/o/oauth2/v2/auth';
  const oauthTokenUrl = options.oauthTokenUrl || 'https://oauth2.googleapis.com/token';
  const oauthUserinfoUrl = options.oauthUserinfoUrl || 'https://openidconnect.googleapis.com/v1/userinfo';
  const oauthFetch = options.oauthFetch || globalThis.fetch;

  const rateLimits = {
    loginIpMax: options.rateLimits?.loginIpMax ?? 12,
    loginUserMax: options.rateLimits?.loginUserMax ?? 8,
    loginWindowMs: options.rateLimits?.loginWindowMs ?? 15 * 60 * 1000,
    registerIpMax: options.rateLimits?.registerIpMax ?? 8,
    registerWindowMs: options.rateLimits?.registerWindowMs ?? 15 * 60 * 1000,
    oauthIpMax: options.rateLimits?.oauthIpMax ?? 25,
    oauthWindowMs: options.rateLimits?.oauthWindowMs ?? 15 * 60 * 1000,
    roomActionMax: options.rateLimits?.roomActionMax ?? 40,
    roomActionWindowMs: options.rateLimits?.roomActionWindowMs ?? 5 * 60 * 1000,
    moveMax: options.rateLimits?.moveMax ?? 180,
    moveWindowMs: options.rateLimits?.moveWindowMs ?? 60 * 1000,
  };

  const limiter = new SlidingRateLimiter();
  const securityOpts = { publicUrl, trustProxy, forceSecureCookie };

  // Hub SSE por inviteToken: Map<inviteToken, Set<{ res, userId }>>
  const roomSubscribers = new Map();

  function getOnlineUserIds(inviteToken) {
    const subs = roomSubscribers.get(inviteToken);
    const ids = new Set();
    if (!subs) return ids;
    for (const sub of subs) ids.add(sub.userId);
    return ids;
  }

  function broadcastRoom(room) {
    if (!room) return;
    const subs = roomSubscribers.get(room.invite_token);
    if (!subs || subs.size === 0) return;
    const onlineIds = getOnlineUserIds(room.invite_token);
    const now = Date.now();
    for (const sub of Array.from(subs)) {
      try {
        const serialized = serializeRoomForUser(db, room, sub.userId, onlineIds, now);
        sub.res.write(`event: state\ndata: ${JSON.stringify(serialized)}\n\n`);
      } catch {
        subs.delete(sub);
      }
    }
    if (subs.size === 0) {
      roomSubscribers.delete(room.invite_token);
    }
  }

  // Heartbeat SSE + limpeza periódica
  const heartbeatInterval = setInterval(() => {
    const now = Date.now();
    for (const [token, subs] of roomSubscribers.entries()) {
      if (subs.size === 0) {
        roomSubscribers.delete(token);
        continue;
      }
      // Checa timeout em partidas cronometradas com clientes conectados
      const room = getRoomByToken(db, token);
      if (room && room.status === 'active' && room.time_control_sec > 0) {
        const checked = applyTimeoutIfExpired(db, room, now);
        if (checked.timedOut) {
          broadcastRoom(checked.room);
        }
      }
      for (const sub of Array.from(subs)) {
        try {
          sub.res.write(': ping\n\n');
        } catch {
          subs.delete(sub);
        }
      }
    }
  }, 20_000);
  heartbeatInterval.unref();

  const cleanupInterval = setInterval(() => {
    try {
      purgeExpired();
      limiter.purge();
    } catch {
      // ignora em caso de encerramento
    }
  }, 10 * 60 * 1000);
  cleanupInterval.unref();

  function createSession(userId, req) {
    const rawToken = randomToken(32);
    const tokenHash = sha256Hex(rawToken);
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;

    db.prepare(
      `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(tokenHash, userId, now, expiresAt, now);

    const cookie = serializeCookie(SESSION_COOKIE, rawToken, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isSecureRequest(req, securityOpts),
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
      path: '/',
    });
    return { rawToken, cookie };
  }

  function deleteSessionFromCookie(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE];
    if (!rawToken) return;
    const tokenHash = sha256Hex(rawToken);
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  function clearSessionCookie(req) {
    return serializeCookie(SESSION_COOKIE, '', {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isSecureRequest(req, securityOpts),
      maxAge: 0,
      path: '/',
    });
  }

  function getAuthUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE];
    if (!rawToken || rawToken.length < 20) return null;
    const tokenHash = sha256Hex(rawToken);
    const now = Date.now();
    const session = db
      .prepare('SELECT token_hash, user_id, expires_at, last_seen_at FROM sessions WHERE token_hash = ?')
      .get(tokenHash);
    if (!session) return null;
    if (session.expires_at <= now) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    if (now - session.last_seen_at > 5 * 60 * 1000) {
      db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(now, tokenHash);
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
    return user || null;
  }

  function requireAuth(req, res, requireCompletedProfile = false) {
    const user = getAuthUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'Faça login para continuar.' });
      return null;
    }
    if (requireCompletedProfile && !user.profile_completed) {
      sendJson(res, 403, { error: 'Complete seu perfil antes de criar ou entrar em partidas.' });
      return null;
    }
    return user;
  }

  function checkCsrf(req, res) {
    const result = validateCsrfOrigin(req, securityOpts);
    if (!result.ok) {
      sendJson(res, 403, { error: result.reason });
      return false;
    }
    return true;
  }

  function checkRate(res, key, max, windowMs, message = 'Muitas tentativas. Aguarde alguns instantes.') {
    const result = limiter.check(key, max, windowMs);
    if (!result.allowed) {
      sendJson(res, 429, { error: message, retryAfterSec: result.retryAfterSec }, {
        'Retry-After': String(result.retryAfterSec),
      });
      return false;
    }
    return true;
  }

  function resolveOAuthBaseUrl(req) {
    if (!googleCredentialsConfigured) return null;
    if (parsedPublicUrl) return parsedPublicUrl.baseUrl;
    if (rawPublicUrl) return null;
    const addr = server.address();
    if (!addr || typeof addr !== 'object' || !isLoopbackAddress(addr.address)) {
      return null;
    }
    return getValidatedLoopbackOrigin(req, addr.port, securityOpts);
  }

  function serveFile(res, filePath, contentType, cacheControl) {
    fs.readFile(filePath, (err, content) => {
      if (err) {
        sendJson(res, 404, { error: 'Arquivo não encontrado.' });
        return;
      }
      applySecurityHeaders(res, false);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', cacheControl);
      res.statusCode = 200;
      res.end(content);
    });
  }

  async function handleRequest(req, res) {
    const method = (req.method || 'GET').toUpperCase();
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', 'http://localhost');
    } catch {
      sendJson(res, 400, { error: 'URL inválida.' });
      return;
    }
    const pathname = parsedUrl.pathname;
    const clientIp = getClientIp(req, trustProxy);

    // 1. Arquivos estáticos via allowlist estrita
    if (method === 'GET' || method === 'HEAD') {
      const staticEntry = STATIC_ALLOWLIST.get(pathname);
      if (staticEntry) {
        serveFile(res, staticEntry.filePath, staticEntry.contentType, staticEntry.cacheControl);
        return;
      }

      // Páginas da SPA: /, /estatisticas e /sala/:token
      if (
        pathname === '/' ||
        pathname === '/estatisticas' ||
        (pathname.startsWith('/sala/') && ROOM_TOKEN_RE.test(pathname.slice(6)))
      ) {
        serveFile(res, INDEX_HTML_PATH, 'text/html; charset=utf-8', 'no-cache');
        return;
      }
    }

    // 2. Configurações públicas do app
    if (method === 'GET' && pathname === '/api/config') {
      sendJson(res, 200, {
        googleOAuthEnabled: Boolean(resolveOAuthBaseUrl(req)),
        maxAvatarBytes: MAX_AVATAR_BYTES,
        ratingRange: { min: 200, max: 2500 },
        timeControls: [
          { label: 'Sem relógio', sec: 0 },
          { label: '3 min', sec: 180 },
          { label: '5 min', sec: 300 },
          { label: '10 min', sec: 600 },
          { label: '15 min', sec: 900 },
          { label: '30 min', sec: 1800 },
        ],
        increments: [0, 2, 3, 5, 10],
      });
      return;
    }

    // 3. Autenticação local: cadastro, login, logout, sessão atual
    if (method === 'GET' && pathname === '/api/me') {
      const user = getAuthUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Não autenticado.' });
        return;
      }
      sendJson(res, 200, { user: serializeSelfUser(user) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      if (!checkCsrf(req, res)) return;
      if (!checkRate(res, `reg:ip:${clientIp}`, rateLimits.registerIpMax, rateLimits.registerWindowMs)) return;

      const body = await readJsonBody(req, 16 * 1024);
      const uVal = validateUsername(body.username);
      if (!uVal.ok) {
        sendJson(res, 400, { error: uVal.error });
        return;
      }
      const pVal = validatePassword(body.password);
      if (!pVal.ok) {
        sendJson(res, 400, { error: pVal.error });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(uVal.value);
      if (existing) {
        sendJson(res, 409, { error: 'Este nome de usuário já está em uso.' });
        return;
      }

      const passwordHash = await hashPassword(pVal.value);
      const userId = crypto.randomUUID();
      const now = Date.now();

      try {
        db.prepare(
          `INSERT INTO users (id, username, password_hash, rating_provisional, profile_completed, created_at, updated_at)
           VALUES (?, ?, ?, 1, 0, ?, ?)`
        ).run(userId, uVal.value, passwordHash, now, now);
      } catch (err) {
        if (String(err.message || '').includes('UNIQUE')) {
          sendJson(res, 409, { error: 'Este nome de usuário já está em uso.' });
          return;
        }
        throw err;
      }

      deleteSessionFromCookie(req);
      const { cookie } = createSession(userId, req);
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      sendJson(res, 201, { user: serializeSelfUser(user) }, { 'Set-Cookie': cookie });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      if (!checkCsrf(req, res)) return;
      if (!checkRate(res, `login:ip:${clientIp}`, rateLimits.loginIpMax, rateLimits.loginWindowMs)) return;

      const body = await readJsonBody(req, 16 * 1024);
      const rawUser = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const rawPass = typeof body.password === 'string' ? body.password : '';

      if (!rawUser || !rawPass) {
        sendJson(res, 400, { error: 'Informe nome de usuário e senha.' });
        return;
      }

      if (!checkRate(res, `login:user:${rawUser}`, rateLimits.loginUserMax, rateLimits.loginWindowMs)) return;

      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(rawUser);
      const hashToCheck = user && user.password_hash ? user.password_hash : DUMMY_PASSWORD_HASH;
      const valid = await verifyPassword(rawPass, hashToCheck);

      if (!user || !user.password_hash || !valid) {
        sendJson(res, 401, { error: 'Usuário ou senha incorretos.' });
        return;
      }

      deleteSessionFromCookie(req);
      const { cookie } = createSession(user.id, req);
      sendJson(res, 200, { user: serializeSelfUser(user) }, { 'Set-Cookie': cookie });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      if (!checkCsrf(req, res)) return;
      deleteSessionFromCookie(req);
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie(req) });
      return;
    }

    // 4. Google OAuth Web Server Flow
    if (method === 'GET' && pathname === '/auth/google') {
      const oauthBaseUrl = resolveOAuthBaseUrl(req);
      if (!oauthBaseUrl) {
        sendHtmlError(
          res,
          503,
          'Login com Google indisponível',
          googleCredentialsConfigured
            ? 'Defina PUBLIC_URL válido no servidor para habilitar o login com Google fora de loopback local.'
            : 'Este servidor ainda não configurou GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET.'
        );
        return;
      }
      if (!checkRate(res, `oauth:ip:${clientIp}`, rateLimits.oauthIpMax, rateLimits.oauthWindowMs)) return;

      const state = randomToken(32);
      const browserNonce = randomToken(32);
      const redirectTo = sanitizeRedirectPath(parsedUrl.searchParams.get('next') || '/');
      const now = Date.now();
      const expiresAt = now + OAUTH_STATE_TTL_MS;

      db.prepare(
        `INSERT INTO oauth_states (state_hash, browser_nonce_hash, redirect_to, created_at, expires_at, used_at)
         VALUES (?, ?, ?, ?, ?, NULL)`
      ).run(sha256Hex(state), sha256Hex(browserNonce), redirectTo, now, expiresAt);

      const redirectUri = `${oauthBaseUrl}/auth/google/callback`;
      const authUrl = new URL(oauthAuthUrl);
      authUrl.searchParams.set('client_id', googleClientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid profile');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('prompt', 'select_account');

      const nonceCookie = serializeCookie(OAUTH_NONCE_COOKIE, browserNonce, {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureRequest(req, securityOpts),
        maxAge: Math.floor(OAUTH_STATE_TTL_MS / 1000),
        path: '/auth/google/callback',
      });

      applySecurityHeaders(res, true);
      res.statusCode = 302;
      res.setHeader('Set-Cookie', nonceCookie);
      res.setHeader('Location', authUrl.toString());
      res.end();
      return;
    }

    if (method === 'GET' && pathname === '/auth/google/callback') {
      const clearNonceCookie = serializeCookie(OAUTH_NONCE_COOKIE, '', {
        httpOnly: true,
        sameSite: 'Lax',
        secure: isSecureRequest(req, securityOpts),
        maxAge: 0,
        path: '/auth/google/callback',
      });

      const wantsJson = String(req.headers.accept || '').includes('application/json');
      const failOAuth = (statusCode, title, message) => {
        if (wantsJson) {
          sendJson(res, statusCode, { error: message }, { 'Set-Cookie': clearNonceCookie });
        } else {
          sendHtmlError(res, statusCode, title, message, { 'Set-Cookie': clearNonceCookie });
        }
      };

      const oauthBaseUrl = resolveOAuthBaseUrl(req);
      if (!oauthBaseUrl) {
        failOAuth(
          503,
          'Login com Google indisponível',
          googleCredentialsConfigured
            ? 'OAuth Google requer PUBLIC_URL válido (ou host loopback validado em desenvolvimento local).'
            : 'OAuth Google não configurado neste servidor.'
        );
        return;
      }
      if (!checkRate(res, `oauth:cb:${clientIp}`, rateLimits.oauthIpMax, rateLimits.oauthWindowMs)) return;

      const oauthError = parsedUrl.searchParams.get('error');
      if (oauthError) {
        applySecurityHeaders(res, true);
        res.statusCode = 302;
        res.setHeader('Set-Cookie', clearNonceCookie);
        res.setHeader('Location', '/?authError=google_cancelado');
        res.end();
        return;
      }

      const code = parsedUrl.searchParams.get('code') || '';
      const state = parsedUrl.searchParams.get('state') || '';
      const cookies = parseCookies(req.headers.cookie);
      const browserNonce = cookies[OAUTH_NONCE_COOKIE] || '';

      if (!code || !state || !browserNonce) {
        failOAuth(
          400,
          'Falha na verificação de segurança',
          'Sessão de login com Google inválida ou sem vínculo com este navegador. Tente entrar novamente.'
        );
        return;
      }

      // Consumo atômico de uso único com validação de vínculo ao navegador e prazo
      const now = Date.now();
      const stateHash = sha256Hex(state);
      const nonceHash = sha256Hex(browserNonce);

      let redirectTo = '/';
      let consumed = false;
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = db
          .prepare(
            `SELECT redirect_to FROM oauth_states
             WHERE state_hash = ? AND browser_nonce_hash = ? AND used_at IS NULL AND expires_at > ?`
          )
          .get(stateHash, nonceHash, now);
        if (row) {
          const upd = db
            .prepare(
              `UPDATE oauth_states SET used_at = ?
               WHERE state_hash = ? AND browser_nonce_hash = ? AND used_at IS NULL AND expires_at > ?`
            )
            .run(now, stateHash, nonceHash, now);
          if (upd.changes === 1) {
            consumed = true;
            redirectTo = sanitizeRedirectPath(row.redirect_to);
          }
        }
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignora
        }
        throw err;
      }

      if (!consumed) {
        failOAuth(
          400,
          'Link de autenticação expirado ou inválido',
          'Este login com Google expirou, já foi utilizado ou pertence a outro navegador.'
        );
        return;
      }

      const redirectUri = `${oauthBaseUrl}/auth/google/callback`;

      let tokenData;
      try {
        const tokenResp = await oauthFetch(oauthTokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: googleClientId,
            client_secret: googleClientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }).toString(),
        });
        if (!tokenResp.ok) {
          failOAuth(502, 'Erro ao conectar com o Google', 'Não foi possível validar o código de acesso no Google.');
          return;
        }
        tokenData = await tokenResp.json();
      } catch {
        failOAuth(502, 'Erro ao conectar com o Google', 'Falha de comunicação com o servidor de autenticação Google.');
        return;
      }

      if (!tokenData || typeof tokenData.access_token !== 'string' || !tokenData.access_token) {
        failOAuth(502, 'Resposta inválida do Google', 'Token de acesso ausente na resposta do Google.');
        return;
      }

      let userinfo;
      try {
        const infoResp = await oauthFetch(oauthUserinfoUrl, {
          method: 'GET',
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (!infoResp.ok) {
          failOAuth(502, 'Erro ao obter dados do Google', 'Não foi possível ler a identidade do usuário no Google.');
          return;
        }
        userinfo = await infoResp.json();
      } catch {
        failOAuth(502, 'Erro ao obter dados do Google', 'Falha de comunicação ao consultar o perfil Google.');
        return;
      }

      const googleSub = typeof userinfo?.sub === 'string' ? userinfo.sub.trim() : '';
      if (!googleSub || googleSub.length > 255) {
        failOAuth(502, 'Identificador Google ausente', 'O Google não retornou um identificador único (sub) válido.');
        return;
      }

      // Vinculação ESTRITAMENTE por google_sub — NUNCA vincula automaticamente por e-mail!
      let user = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(googleSub);
      if (!user) {
        const userId = crypto.randomUUID();
        const rawSuggested = typeof userinfo.name === 'string' ? userinfo.name : '';
        const suggestedVal = validateDisplayName(rawSuggested);
        const suggestedName = suggestedVal.ok ? suggestedVal.value : null;

        db.prepare(
          `INSERT INTO users (id, username, password_hash, google_sub, display_name, rating_provisional, profile_completed, created_at, updated_at)
           VALUES (?, NULL, NULL, ?, ?, 1, 0, ?, ?)`
        ).run(userId, googleSub, suggestedName, now, now);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      }

      deleteSessionFromCookie(req);
      const { cookie: sessionCookie } = createSession(user.id, req);

      let targetLocation = redirectTo;
      if (!user.profile_completed && redirectTo !== '/') {
        targetLocation = `/?next=${encodeURIComponent(redirectTo)}`;
      }

      applySecurityHeaders(res, true);
      res.statusCode = 302;
      res.setHeader('Set-Cookie', [clearNonceCookie, sessionCookie]);
      res.setHeader('Location', targetLocation);
      res.end();
      return;
    }

    // 5. Perfil do usuário
    if ((method === 'PUT' || method === 'PATCH') && pathname === '/api/profile') {
      if (!checkCsrf(req, res)) return;
      const user = requireAuth(req, res, false);
      if (!user) return;
      if (!checkRate(res, `profile:${user.id}`, 30, 5 * 60 * 1000)) return;

      const body = await readJsonBody(req, 200 * 1024);

      const nameVal = validateDisplayName(body.displayName);
      if (!nameVal.ok) {
        sendJson(res, 400, { error: nameVal.error });
        return;
      }

      const countryCode = normalizeCountryCode(body.countryCode);
      if (!isValidCountryCode(countryCode)) {
        sendJson(res, 400, { error: 'Selecione um país válido na lista.' });
        return;
      }

      let avatarData = user.avatar_data;
      if (Object.prototype.hasOwnProperty.call(body, 'avatarData')) {
        const avatarVal = validateAvatarDataUrl(body.avatarData);
        if (!avatarVal.ok) {
          sendJson(res, 400, { error: avatarVal.error });
          return;
        }
        avatarData = avatarVal.value;
      }

      const now = Date.now();
      let initialRating = user.initial_rating;
      let profileCreatedAt = user.profile_created_at;

      if (!user.profile_completed) {
        const ratingVal = validateInitialRating(body.initialRating);
        if (!ratingVal.ok) {
          sendJson(res, 400, { error: ratingVal.error });
          return;
        }
        initialRating = ratingVal.value;
        profileCreatedAt = now;
      } else if (
        Object.prototype.hasOwnProperty.call(body, 'initialRating') &&
        body.initialRating !== null &&
        body.initialRating !== undefined &&
        Number(body.initialRating) !== user.initial_rating
      ) {
        sendJson(res, 400, {
          error: 'O rating inicial só pode ser definido na criação do perfil e não pode ser alterado depois.',
        });
        return;
      }

      db.prepare(
        `UPDATE users
         SET display_name = ?,
             country_code = ?,
             avatar_data = ?,
             initial_rating = ?,
             rating_provisional = 1,
             profile_completed = 1,
             profile_created_at = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(nameVal.value, countryCode, avatarData ?? null, initialRating, profileCreatedAt, now, user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
      sendJson(res, 200, { user: serializeSelfUser(updated) });
      return;
    }

    // 6. Estatísticas pessoais do jogador autenticado (somente partidas encerradas da sessão)
    if (method === 'GET' && pathname === '/api/stats') {
      const user = requireAuth(req, res, false);
      if (!user) return;
      const stats = getUserStats(db, user.id);
      sendJson(res, 200, { stats });
      return;
    }

    // 7. Salas privadas de xadrez
    if (method === 'GET' && pathname === '/api/rooms') {
      const user = requireAuth(req, res, true);
      if (!user) return;
      const rooms = listUserRooms(db, user.id, 20);
      sendJson(res, 200, { rooms });
      return;
    }

    if (method === 'POST' && pathname === '/api/rooms') {
      if (!checkCsrf(req, res)) return;
      const user = requireAuth(req, res, true);
      if (!user) return;
      if (!checkRate(res, `room:create:${user.id}`, rateLimits.roomActionMax, rateLimits.roomActionWindowMs)) return;

      const body = await readJsonBody(req, 16 * 1024);
      const room = createRoom(db, user, {
        color: body.color,
        timeControlSec: body.timeControlSec,
        incrementSec: body.incrementSec,
      });
      const serialized = serializeRoomForUser(db, room, user.id, getOnlineUserIds(room.invite_token));
      sendJson(res, 201, {
        room: serialized,
        invitePath: `/sala/${room.invite_token}`,
      });
      return;
    }

    // Rotas /api/rooms/:token e sub-recursos
    const roomMatch = /^\/api\/rooms\/([A-Za-z0-9_-]{16,80})(?:\/(join|move|resign|draw|rematch|timeout|events))?$/.exec(
      pathname
    );
    if (roomMatch) {
      const inviteToken = roomMatch[1];
      const subAction = roomMatch[2] || null;

      if (method === 'GET' && !subAction) {
        const user = requireAuth(req, res, true);
        if (!user) return;
        const room = getRoomByToken(db, inviteToken);
        if (!room) {
          sendJson(res, 404, { error: 'Sala não encontrada.' });
          return;
        }
        const checked = applyTimeoutIfExpired(db, room);
        if (checked.timedOut) {
          broadcastRoom(checked.room);
        }
        const serialized = serializeRoomForUser(db, checked.room, user.id, getOnlineUserIds(inviteToken));
        sendJson(res, 200, { room: serialized });
        return;
      }

      if (method === 'GET' && subAction === 'events') {
        const user = requireAuth(req, res, true);
        if (!user) return;
        const room = getRoomByToken(db, inviteToken);
        if (!room) {
          sendJson(res, 404, { error: 'Sala não encontrada.' });
          return;
        }
        const isParticipant = getParticipantColor(room, user.id) !== null;
        if (!isParticipant) {
          sendJson(res, 403, { error: 'Entre na sala para acompanhar os lances em tempo real.' });
          return;
        }

        const checked = applyTimeoutIfExpired(db, room);
        const currentRoom = checked.room;

        applySecurityHeaders(res, true);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        let subs = roomSubscribers.get(inviteToken);
        if (!subs) {
          subs = new Set();
          roomSubscribers.set(inviteToken, subs);
        }
        const entry = { res, userId: user.id };
        subs.add(entry);

        const initial = serializeRoomForUser(db, currentRoom, user.id, getOnlineUserIds(inviteToken));
        res.write(`event: state\ndata: ${JSON.stringify(initial)}\n\n`);

        // Notifica o outro jogador sobre a presença online
        for (const other of subs) {
          if (other !== entry) {
            try {
              const payload = serializeRoomForUser(db, currentRoom, other.userId, getOnlineUserIds(inviteToken));
              other.res.write(`event: state\ndata: ${JSON.stringify(payload)}\n\n`);
            } catch {
              subs.delete(other);
            }
          }
        }

        req.on('close', () => {
          subs.delete(entry);
          if (subs.size === 0) {
            roomSubscribers.delete(inviteToken);
          } else {
            const latest = getRoomByToken(db, inviteToken);
            if (latest) broadcastRoom(latest);
          }
        });
        return;
      }

      if (method === 'POST' && subAction === 'join') {
        if (!checkCsrf(req, res)) return;
        const user = requireAuth(req, res, true);
        if (!user) return;
        if (!checkRate(res, `room:join:${user.id}`, rateLimits.roomActionMax, rateLimits.roomActionWindowMs)) return;

        await readJsonBody(req, 8 * 1024);
        const result = joinRoom(db, inviteToken, user);
        if (result.changed) {
          broadcastRoom(result.room);
        }
        const serialized = serializeRoomForUser(db, result.room, user.id, getOnlineUserIds(inviteToken));
        sendJson(res, 200, { room: serialized, joined: result.joined });
        return;
      }

      if (method === 'POST' && subAction === 'move') {
        if (!checkCsrf(req, res)) return;
        const user = requireAuth(req, res, true);
        if (!user) return;
        if (!checkRate(res, `room:move:${user.id}`, rateLimits.moveMax, rateLimits.moveWindowMs)) return;

        const body = await readJsonBody(req, 8 * 1024);
        const result = makeMove(db, inviteToken, user, body);
        broadcastRoom(result.room);
        const serialized = serializeRoomForUser(db, result.room, user.id, getOnlineUserIds(inviteToken));
        if (result.timedOut) {
          sendJson(res, 409, { error: 'O tempo da partida esgotou.', room: serialized });
          return;
        }
        sendJson(res, 200, { room: serialized, move: result.move });
        return;
      }

      if (method === 'POST' && subAction === 'resign') {
        if (!checkCsrf(req, res)) return;
        const user = requireAuth(req, res, true);
        if (!user) return;
        await readJsonBody(req, 4 * 1024);
        const updated = resignRoom(db, inviteToken, user);
        broadcastRoom(updated);
        const serialized = serializeRoomForUser(db, updated, user.id, getOnlineUserIds(inviteToken));
        sendJson(res, 200, { room: serialized });
        return;
      }

      if (method === 'POST' && subAction === 'draw') {
        if (!checkCsrf(req, res)) return;
        const user = requireAuth(req, res, true);
        if (!user) return;
        const body = await readJsonBody(req, 4 * 1024);
        const updated = handleDrawAction(db, inviteToken, user, body.action);
        broadcastRoom(updated);
        const serialized = serializeRoomForUser(db, updated, user.id, getOnlineUserIds(inviteToken));
        sendJson(res, 200, { room: serialized });
        return;
      }

      if (method === 'POST' && subAction === 'rematch') {
        if (!checkCsrf(req, res)) return;
        const user = requireAuth(req, res, true);
        if (!user) return;
        await readJsonBody(req, 4 * 1024);
        const result = handleRematch(db, inviteToken, user);
        broadcastRoom(result.room);
        const serialized = serializeRoomForUser(db, result.room, user.id, getOnlineUserIds(inviteToken));
        const rematchSerialized = result.rematchRoom
          ? serializeRoomForUser(db, result.rematchRoom, user.id, getOnlineUserIds(result.rematchRoom.invite_token))
          : null;
        sendJson(res, 200, { room: serialized, rematchRoom: rematchSerialized, created: result.created });
        return;
      }

      if (method === 'POST' && subAction === 'timeout') {
        if (!checkCsrf(req, res)) return;
        const user = requireAuth(req, res, true);
        if (!user) return;
        await readJsonBody(req, 4 * 1024);
        const room = getRoomByToken(db, inviteToken);
        if (!room) {
          sendJson(res, 404, { error: 'Sala não encontrada.' });
          return;
        }
        if (getParticipantColor(room, user.id) === null) {
          sendJson(res, 403, { error: 'Você não faz parte desta sala privada.' });
          return;
        }
        const checked = applyTimeoutIfExpired(db, room);
        if (checked.timedOut) {
          broadcastRoom(checked.room);
        }
        const serialized = serializeRoomForUser(db, checked.room, user.id, getOnlineUserIds(inviteToken));
        sendJson(res, 200, { room: serialized, timedOut: checked.timedOut });
        return;
      }
    }

    sendJson(res, 404, { error: 'Rota não encontrada.' });
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      if (res.headersSent) {
        try {
          res.end();
        } catch {
          // ignora
        }
        return;
      }
      const status = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
      const message = status >= 500 ? 'Erro interno do servidor.' : err.message || 'Requisição inválida.';
      const extraHeaders = status === 413 ? { Connection: 'close' } : {};
      sendJson(res, status, { error: message }, extraHeaders);
    });
  });

  function closeAll() {
    clearInterval(heartbeatInterval);
    clearInterval(cleanupInterval);
    for (const subs of roomSubscribers.values()) {
      for (const sub of subs) {
        try {
          sub.res.end();
        } catch {
          // ignora
        }
      }
    }
    roomSubscribers.clear();
    return new Promise((resolve) => {
      server.close(() => {
        try {
          db.close();
        } catch {
          // ignora
        }
        resolve();
      });
    });
  }

  return { server, db, closeAll };
}

function startServer() {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  const { server, closeAll } = createOnlineServer();

  server.listen(port, host, () => {
    const publicInfo = process.env.PUBLIC_URL ? ` (PUBLIC_URL: ${process.env.PUBLIC_URL})` : '';
    const hasGoogleCreds = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
    const hasValidPublicUrl = Boolean(parsePublicUrl(process.env.PUBLIC_URL));
    const trustProxy = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true';
    const isLoopbackBind = isLoopbackAddress(host) && !trustProxy;
    let oauthInfo = 'Google OAuth: desativado (configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET)';
    if (hasGoogleCreds) {
      if (hasValidPublicUrl) {
        oauthInfo = 'Google OAuth: ativo';
      } else if (!process.env.PUBLIC_URL && isLoopbackBind) {
        oauthInfo = 'Google OAuth: ativo apenas em loopback local (defina PUBLIC_URL para produção)';
      } else {
        oauthInfo = 'Google OAuth: bloqueado (defina PUBLIC_URL válido para habilitar fora de loopback)';
      }
    }
    console.log(`Roque Online ativo em http://${host}:${port}${publicInfo} · ${oauthInfo}`);
  });

  const shutdown = () => {
    closeAll().then(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { createOnlineServer, startServer };
