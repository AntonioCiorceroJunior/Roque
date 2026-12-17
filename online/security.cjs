'use strict';

const crypto = require('node:crypto');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 5;
const SCRYPT_KEYLEN = 64;
const MAX_AVATAR_BYTES = 120 * 1024; // 120 KB decodificados

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    if (typeof password !== 'string') {
      reject(new Error('Senha inválida'));
      return;
    }
    const salt = crypto.randomBytes(16);
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(`scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derivedKey.toString('hex')}`);
      }
    );
  });
}

function verifyPassword(password, storedHash) {
  return new Promise((resolve) => {
    if (typeof password !== 'string' || typeof storedHash !== 'string') {
      resolve(false);
      return;
    }
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      resolve(false);
      return;
    }
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const saltHex = parts[4];
    const hashHex = parts[5];
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || !saltHex || !hashHex) {
      resolve(false);
      return;
    }
    let salt;
    let expected;
    try {
      salt = Buffer.from(saltHex, 'hex');
      expected = Buffer.from(hashHex, 'hex');
    } catch {
      resolve(false);
      return;
    }
    if (salt.length < 8 || expected.length === 0) {
      resolve(false);
      return;
    }
    crypto.scrypt(password, salt, expected.length, { N, r, p }, (err, derivedKey) => {
      if (err || derivedKey.length !== expected.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expected));
    });
  });
}

function parseCookies(headerValue) {
  const result = Object.create(null);
  if (!headerValue || typeof headerValue !== 'string') return result;
  const pairs = headerValue.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = pair.slice(0, eqIdx).trim();
    const rawVal = pair.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }
  if (options.httpOnly !== false) {
    parts.push('HttpOnly');
  }
  parts.push(`SameSite=${options.sameSite || 'Lax'}`);
  if (options.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function parsePublicUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return {
      baseUrl: `${parsed.origin}${cleanPath}`,
      origin: parsed.origin,
      protocol: parsed.protocol,
      hostname: parsed.hostname,
    };
  } catch {
    return null;
  }
}

function isLoopbackAddress(addr) {
  if (typeof addr !== 'string') return false;
  const clean = addr.trim().toLowerCase();
  return (
    clean === '127.0.0.1' ||
    clean === '::1' ||
    clean === '::ffff:127.0.0.1' ||
    clean === 'localhost' ||
    clean === '[::1]'
  );
}

function getValidatedLoopbackOrigin(req, expectedPort, options = {}) {
  if (options.trustProxy) return null;
  if (req.headers['x-forwarded-host'] || req.headers['x-forwarded-for']) return null;
  const remoteAddr = req.socket?.remoteAddress;
  const localAddr = req.socket?.localAddress;
  if (remoteAddr && !isLoopbackAddress(remoteAddr)) return null;
  if (localAddr && !isLoopbackAddress(localAddr)) return null;

  const rawHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  if (!rawHost || /[\s/@\\?#]/.test(rawHost)) return null;

  let parsed;
  try {
    parsed = new URL(`http://${rawHost}`);
  } catch {
    return null;
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== '127.0.0.1' && hostname !== 'localhost' && hostname !== '[::1]') {
    return null;
  }
  if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    return null;
  }
  const hostPort = parsed.port ? Number(parsed.port) : 80;
  if (!Number.isInteger(hostPort) || hostPort < 1 || hostPort > 65535) return null;
  if (Number.isInteger(expectedPort) && expectedPort > 0 && hostPort !== expectedPort) {
    return null;
  }
  const proto = isSecureRequest(req, options) ? 'https' : 'http';
  const portSuffix =
    (proto === 'http' && hostPort === 80) || (proto === 'https' && hostPort === 443) ? '' : `:${hostPort}`;
  return `${proto}://${hostname}${portSuffix}`;
}

function isSecureRequest(req, options = {}) {
  if (options.forceSecureCookie === true) return true;
  if (options.forceSecureCookie === false) return false;
  const parsedPublic = parsePublicUrl(options.publicUrl);
  if (parsedPublic && parsedPublic.protocol === 'https:') return true;
  if (req.socket && req.socket.encrypted) return true;
  if (options.trustProxy) {
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    if (proto === 'https') return true;
  }
  return false;
}

function getClientIp(req, trustProxy = false) {
  if (trustProxy && req.headers['x-forwarded-for']) {
    const first = String(req.headers['x-forwarded-for']).split(',')[0].trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

function getAllowedOrigins(req, options = {}) {
  const allowed = new Set();
  const parsedPublic = parsePublicUrl(options.publicUrl);
  if (parsedPublic) {
    allowed.add(parsedPublic.origin);
    return allowed;
  }
  const host = req.headers.host;
  if (host) {
    const proto = isSecureRequest(req, options) ? 'https' : 'http';
    allowed.add(`${proto}://${host}`);
    // Se atrás de proxy sem PUBLIC_URL explícita, ainda restringe ao próprio host
    if (options.trustProxy) {
      allowed.add(`https://${host}`);
    }
  }
  return allowed;
}

function validateCsrfOrigin(req, options = {}) {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return { ok: false, reason: 'Origem cruzada bloqueada.' };
  }

  const allowed = getAllowedOrigins(req, options);
  const originHeader = req.headers.origin;
  if (originHeader) {
    try {
      const normalized = new URL(originHeader).origin;
      if (allowed.has(normalized)) return { ok: true };
    } catch {
      // origem malformada
    }
    return { ok: false, reason: 'Cabeçalho Origin não autorizado.' };
  }

  const refererHeader = req.headers.referer;
  if (refererHeader) {
    try {
      const normalized = new URL(refererHeader).origin;
      if (allowed.has(normalized)) return { ok: true };
    } catch {
      // referer malformado
    }
    return { ok: false, reason: 'Cabeçalho Referer não autorizado.' };
  }

  return { ok: false, reason: 'Cabeçalho de origem obrigatório para alterações.' };
}

function readJsonBody(req, maxBytes = 32 * 1024) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (contentType && !contentType.includes('application/json')) {
      const err = new Error('Tipo de conteúdo deve ser application/json.');
      err.statusCode = 415;
      reject(err);
      return;
    }

    const declaredLen = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
      const err = new Error('Corpo da requisição excede o limite permitido.');
      err.statusCode = 413;
      reject(err);
      return;
    }

    let total = 0;
    const chunks = [];
    let finished = false;

    const fail = (message, statusCode) => {
      if (finished) return;
      finished = true;
      const err = new Error(message);
      err.statusCode = statusCode;
      reject(err);
    };

    req.on('data', (chunk) => {
      if (finished) return;
      total += chunk.length;
      if (total > maxBytes) {
        req.pause();
        fail('Corpo da requisição excede o limite permitido.', 413);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (finished) return;
      finished = true;
      if (total === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('JSON deve ser um objeto.');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('JSON inválido.');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', () => {
      fail('Erro ao ler requisição.', 400);
    });
  });
}

class SlidingRateLimiter {
  constructor() {
    this.buckets = new Map();
  }

  check(key, limit, windowMs, now = Date.now()) {
    const cutoff = now - windowMs;
    let timestamps = this.buckets.get(key);
    if (!timestamps) {
      timestamps = [];
      this.buckets.set(key, timestamps);
    }
    while (timestamps.length > 0 && timestamps[0] <= cutoff) {
      timestamps.shift();
    }
    if (timestamps.length >= limit) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
    timestamps.push(now);
    return { allowed: true, remaining: limit - timestamps.length };
  }

  purge(maxAgeMs = 30 * 60 * 1000, now = Date.now()) {
    const cutoff = now - maxAgeMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      while (timestamps.length > 0 && timestamps[0] <= cutoff) {
        timestamps.shift();
      }
      if (timestamps.length === 0) {
        this.buckets.delete(key);
      }
    }
  }
}

function validateUsername(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Informe um nome de usuário.' };
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 24) {
    return { ok: false, error: 'Nome de usuário deve ter entre 3 e 24 caracteres.' };
  }
  if (!/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(normalized)) {
    return { ok: false, error: 'Use apenas letras sem acento, números, ponto, traço ou sublinhado.' };
  }
  return { ok: true, value: normalized };
}

function validatePassword(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Informe uma senha.' };
  if (raw.length < 8) {
    return { ok: false, error: 'A senha precisa ter pelo menos 8 caracteres.' };
  }
  if (raw.length > 128) {
    return { ok: false, error: 'A senha é longa demais (máximo 128 caracteres).' };
  }
  return { ok: true, value: raw };
}

function validateDisplayName(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Informe seu nome de exibição.' };
  // Remove caracteres de controle e normaliza espaços
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 40) {
    return { ok: false, error: 'O nome de exibição deve ter entre 2 e 40 caracteres.' };
  }
  return { ok: true, value: cleaned };
}

function validateInitialRating(raw) {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 200 || num > 2500) {
    return { ok: false, error: 'O rating inicial deve ser um número inteiro entre 200 e 2500.' };
  }
  return { ok: true, value: num };
}

function validateAvatarDataUrl(raw) {
  if (raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Formato de foto inválido.' };
  }
  if (/svg/i.test(raw.slice(0, 64))) {
    return { ok: false, error: 'Imagens SVG não são permitidas por segurança. Envie JPG, PNG ou WebP.' };
  }
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(raw);
  if (!match) {
    return { ok: false, error: 'Foto deve estar em formato JPG, PNG ou WebP.' };
  }
  const mimeSubtype = match[1];
  const base64Clean = match[2].replace(/\s+/g, '');
  let buf;
  try {
    buf = Buffer.from(base64Clean, 'base64');
  } catch {
    return { ok: false, error: 'Dados da imagem inválidos.' };
  }
  if (buf.length < 16) {
    return { ok: false, error: 'Arquivo de imagem corrompido ou vazio.' };
  }
  if (buf.length > MAX_AVATAR_BYTES) {
    return { ok: false, error: 'A foto comprimida excede o limite máximo de 120 KB.' };
  }

  // Checagem estrita de magic bytes para impedir spoofing (ex.: SVG/HTML renomeado)
  const headAscii = buf.subarray(0, Math.min(buf.length, 64)).toString('utf8').toLowerCase();
  if (headAscii.includes('<svg') || headAscii.includes('<?xml') || headAscii.includes('<html')) {
    return { ok: false, error: 'Conteúdo SVG/XML não é permitido.' };
  }

  let magicOk = false;
  if (mimeSubtype === 'jpeg') {
    magicOk = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  } else if (mimeSubtype === 'png') {
    magicOk =
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a;
  } else if (mimeSubtype === 'webp') {
    magicOk =
      buf.length >= 12 &&
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50;
  }

  if (!magicOk) {
    return { ok: false, error: 'O conteúdo do arquivo não corresponde ao tipo de imagem informado.' };
  }

  return {
    ok: true,
    value: `data:image/${mimeSubtype};base64,${buf.toString('base64')}`,
  };
}

function sanitizeRedirectPath(raw) {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/';
  }
  if (/^\/(sala\/[A-Za-z0-9_-]{16,80})?$/.test(trimmed)) {
    return trimmed;
  }
  return '/';
}

module.exports = {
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
};
