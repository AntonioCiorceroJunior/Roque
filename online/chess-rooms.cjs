'use strict';

const crypto = require('node:crypto');
const { Chess } = require('chess.js');
const { randomToken } = require('./security.cjs');
const { getCountry } = require('./countries.cjs');

const ALLOWED_TIME_CONTROLS = new Set([0, 180, 300, 600, 900, 1800]);
const ALLOWED_INCREMENTS = new Set([0, 2, 3, 5, 10]);
const SQUARE_RE = /^[a-h][1-8]$/;
const PROMO_RE = /^[qrbn]$/;

function httpError(statusCode, message, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignora erro de rollback se já revertido
    }
    throw err;
  }
}

function buildChessFromRoom(room) {
  const chess = new Chess();
  const moves = safeJsonParse(room.moves_json, []);
  for (const m of moves) {
    const input = { from: m.from, to: m.to };
    if (m.promotion) input.promotion = m.promotion;
    chess.move(input);
  }
  return { chess, moves };
}

function getParticipantColor(room, userId) {
  if (!userId) return null;
  if (room.white_user_id === userId) return 'w';
  if (room.black_user_id === userId) return 'b';
  return null;
}

function getOpponentId(room, userId) {
  if (room.white_user_id === userId) return room.black_user_id;
  if (room.black_user_id === userId) return room.white_user_id;
  return null;
}

function getPublicUserSummary(db, userId) {
  if (!userId) return null;
  const row = db
    .prepare(
      `SELECT id, display_name, country_code, avatar_data, initial_rating, rating_provisional
       FROM users WHERE id = ?`
    )
    .get(userId);
  if (!row) return null;
  const country = getCountry(row.country_code);
  return {
    id: row.id,
    displayName: row.display_name || 'Jogador',
    countryCode: country ? country.code : null,
    countryName: country ? country.name : null,
    countryFlag: country ? country.flag : '',
    avatarData: row.avatar_data || null,
    initialRating: row.initial_rating ?? null,
    ratingProvisional: Boolean(row.rating_provisional),
  };
}

function computeLiveClocks(room, turn, now = Date.now()) {
  let whiteTimeMs = room.white_time_ms || 0;
  let blackTimeMs = room.black_time_ms || 0;
  if (room.status === 'active' && room.time_control_sec > 0 && room.turn_started_at) {
    const elapsed = Math.max(0, now - room.turn_started_at);
    if (turn === 'w') {
      whiteTimeMs = Math.max(0, whiteTimeMs - elapsed);
    } else {
      blackTimeMs = Math.max(0, blackTimeMs - elapsed);
    }
  }
  return { whiteTimeMs, blackTimeMs };
}

function applyTimeoutIfExpired(db, room, now = Date.now()) {
  if (room.status !== 'active' || room.time_control_sec <= 0 || !room.turn_started_at) {
    return { room, timedOut: false };
  }
  const chess = new Chess(room.fen);
  const turn = chess.turn();
  const { whiteTimeMs, blackTimeMs } = computeLiveClocks(room, turn, now);
  const expired = (turn === 'w' && whiteTimeMs <= 0) || (turn === 'b' && blackTimeMs <= 0);
  if (!expired) {
    return { room, timedOut: false };
  }

  const winnerColor = turn === 'w' ? 'b' : 'w';
  const result = winnerColor === 'w' ? '1-0' : '0-1';
  const winnerUserId = winnerColor === 'w' ? room.white_user_id : room.black_user_id;

  db.prepare(
    `UPDATE rooms
     SET status = 'finished',
         result = ?,
         result_reason = 'timeout',
         winner_user_id = ?,
         white_time_ms = ?,
         black_time_ms = ?,
         turn_started_at = NULL,
         draw_offer_by = NULL,
         version = version + 1,
         updated_at = ?,
         finished_at = ?
     WHERE id = ? AND status = 'active'`
  ).run(result, winnerUserId ?? null, whiteTimeMs, blackTimeMs, now, now, room.id);

  const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
  return { room: updated, timedOut: true };
}

function getRoomByToken(db, inviteToken) {
  if (typeof inviteToken !== 'string' || !/^[A-Za-z0-9_-]{16,80}$/.test(inviteToken)) {
    return null;
  }
  return db.prepare('SELECT * FROM rooms WHERE invite_token = ?').get(inviteToken) || null;
}

function createRoom(db, user, options = {}, now = Date.now()) {
  const colorPref = options.color === 'w' || options.color === 'b' || options.color === 'random'
    ? options.color
    : 'random';

  const timeControlSec = options.timeControlSec === undefined ? 600 : Number(options.timeControlSec);
  if (!ALLOWED_TIME_CONTROLS.has(timeControlSec)) {
    throw httpError(400, 'Controle de tempo inválido.');
  }

  const rawInc = options.incrementSec === undefined ? 0 : Number(options.incrementSec);
  if (!ALLOWED_INCREMENTS.has(rawInc)) {
    throw httpError(400, 'Incremento inválido.');
  }
  const incrementSec = timeControlSec === 0 ? 0 : rawInc;

  const assignedColor =
    colorPref === 'random' ? (crypto.randomInt(2) === 0 ? 'w' : 'b') : colorPref;

  const id = crypto.randomUUID();
  const inviteToken = randomToken(24);
  const initialMs = timeControlSec * 1000;
  const chess = new Chess();

  const whiteUserId = assignedColor === 'w' ? user.id : null;
  const blackUserId = assignedColor === 'b' ? user.id : null;

  db.prepare(
    `INSERT INTO rooms (
      id, invite_token, creator_id, white_user_id, black_user_id, creator_color,
      time_control_sec, increment_sec, white_time_ms, black_time_ms, turn_started_at,
      status, fen, moves_json, version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'waiting', ?, '[]', 1, ?, ?)`
  ).run(
    id,
    inviteToken,
    user.id,
    whiteUserId,
    blackUserId,
    colorPref,
    timeControlSec,
    incrementSec,
    initialMs,
    initialMs,
    chess.fen(),
    now,
    now
  );

  return db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
}

function joinRoom(db, inviteToken, user, now = Date.now()) {
  return runInTransaction(db, () => {
    const room = getRoomByToken(db, inviteToken);
    if (!room) {
      throw httpError(404, 'Sala não encontrada. Verifique o link de convite.');
    }

    const existingColor = getParticipantColor(room, user.id);
    if (existingColor) {
      const checked = applyTimeoutIfExpired(db, room, now);
      return { room: checked.room, joined: false, changed: checked.timedOut };
    }

    if (room.status !== 'waiting' || (room.white_user_id && room.black_user_id)) {
      throw httpError(403, 'Esta sala privada já está completa com dois jogadores.');
    }

    if (room.creator_id === user.id) {
      throw httpError(400, 'Você precisa de uma segunda conta para entrar como adversário.');
    }

    const assignWhite = !room.white_user_id;
    const whiteUserId = assignWhite ? user.id : room.white_user_id;
    const blackUserId = assignWhite ? room.black_user_id : user.id;
    const turnStartedAt = room.time_control_sec > 0 ? now : null;

    db.prepare(
      `UPDATE rooms
       SET white_user_id = ?,
           black_user_id = ?,
           status = 'active',
           turn_started_at = ?,
           version = version + 1,
           updated_at = ?
       WHERE id = ? AND status = 'waiting'`
    ).run(whiteUserId, blackUserId, turnStartedAt, now, room.id);

    const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
    return { room: updated, joined: true, changed: true };
  });
}

function makeMove(db, inviteToken, user, payload, now = Date.now()) {
  const from = typeof payload?.from === 'string' ? payload.from.trim().toLowerCase() : '';
  const to = typeof payload?.to === 'string' ? payload.to.trim().toLowerCase() : '';
  const promotion =
    payload?.promotion !== undefined && payload?.promotion !== null && payload?.promotion !== ''
      ? String(payload.promotion).trim().toLowerCase()
      : null;

  if (!SQUARE_RE.test(from) || !SQUARE_RE.test(to)) {
    throw httpError(400, 'Casas de origem ou destino inválidas.');
  }
  if (promotion !== null && !PROMO_RE.test(promotion)) {
    throw httpError(400, 'Peça de promoção inválida.');
  }

  return runInTransaction(db, () => {
    const room = getRoomByToken(db, inviteToken);
    if (!room) {
      throw httpError(404, 'Sala não encontrada.');
    }

    const myColor = getParticipantColor(room, user.id);
    if (!myColor) {
      throw httpError(403, 'Você não faz parte desta sala privada.');
    }

    if (room.status === 'waiting') {
      throw httpError(409, 'Aguarde o segundo jogador entrar na sala antes de jogar.');
    }
    if (room.status !== 'active') {
      throw httpError(409, 'Esta partida já foi encerrada.');
    }

    const timeoutCheck = applyTimeoutIfExpired(db, room, now);
    if (timeoutCheck.timedOut) {
      return { room: timeoutCheck.room, timedOut: true };
    }

    const { chess, moves } = buildChessFromRoom(room);
    if (chess.turn() !== myColor) {
      throw httpError(409, 'Não é a sua vez de jogar.');
    }

    const moveInput = { from, to };
    if (promotion) moveInput.promotion = promotion;

    let moved;
    try {
      moved = chess.move(moveInput);
    } catch {
      moved = null;
    }
    if (!moved) {
      throw httpError(400, 'Lance ilegal para a posição atual.');
    }

    let whiteTimeMs = room.white_time_ms;
    let blackTimeMs = room.black_time_ms;
    if (room.time_control_sec > 0 && room.turn_started_at) {
      const elapsed = Math.max(0, now - room.turn_started_at);
      const incMs = (room.increment_sec || 0) * 1000;
      if (myColor === 'w') {
        whiteTimeMs = Math.max(0, whiteTimeMs - elapsed) + incMs;
      } else {
        blackTimeMs = Math.max(0, blackTimeMs - elapsed) + incMs;
      }
    }

    const nextMoves = [
      ...moves,
      {
        san: moved.san,
        from: moved.from,
        to: moved.to,
        promotion: moved.promotion || null,
        color: moved.color,
        fen: chess.fen(),
        at: now,
      },
    ];

    let status = 'active';
    let result = null;
    let resultReason = null;
    let winnerUserId = null;
    let finishedAt = null;
    let turnStartedAt = room.time_control_sec > 0 ? now : null;

    if (chess.isCheckmate()) {
      status = 'finished';
      result = myColor === 'w' ? '1-0' : '0-1';
      resultReason = 'checkmate';
      winnerUserId = user.id;
      finishedAt = now;
      turnStartedAt = null;
    } else if (chess.isStalemate()) {
      status = 'finished';
      result = '1/2-1/2';
      resultReason = 'stalemate';
      finishedAt = now;
      turnStartedAt = null;
    } else if (chess.isThreefoldRepetition()) {
      status = 'finished';
      result = '1/2-1/2';
      resultReason = 'threefold';
      finishedAt = now;
      turnStartedAt = null;
    } else if (chess.isInsufficientMaterial()) {
      status = 'finished';
      result = '1/2-1/2';
      resultReason = 'insufficient';
      finishedAt = now;
      turnStartedAt = null;
    } else if (chess.isDrawByFiftyMoves() || chess.isDraw()) {
      status = 'finished';
      result = '1/2-1/2';
      resultReason = 'fifty_moves';
      finishedAt = now;
      turnStartedAt = null;
    }

    db.prepare(
      `UPDATE rooms
       SET fen = ?,
           moves_json = ?,
           last_move_json = ?,
           white_time_ms = ?,
           black_time_ms = ?,
           turn_started_at = ?,
           status = ?,
           result = ?,
           result_reason = ?,
           winner_user_id = ?,
           draw_offer_by = NULL,
           version = version + 1,
           updated_at = ?,
           finished_at = ?
       WHERE id = ?`
    ).run(
      chess.fen(),
      JSON.stringify(nextMoves),
      JSON.stringify({ from: moved.from, to: moved.to }),
      whiteTimeMs,
      blackTimeMs,
      turnStartedAt,
      status,
      result,
      resultReason,
      winnerUserId,
      now,
      finishedAt,
      room.id
    );

    const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
    return { room: updated, timedOut: false, move: moved.san };
  });
}

function resignRoom(db, inviteToken, user, now = Date.now()) {
  return runInTransaction(db, () => {
    const room = getRoomByToken(db, inviteToken);
    if (!room) {
      throw httpError(404, 'Sala não encontrada.');
    }
    const myColor = getParticipantColor(room, user.id);
    if (!myColor) {
      throw httpError(403, 'Você não faz parte desta sala privada.');
    }
    if (room.status !== 'active') {
      throw httpError(409, 'Só é possível desistir durante uma partida em andamento.');
    }

    const chess = new Chess(room.fen);
    const { whiteTimeMs, blackTimeMs } = computeLiveClocks(room, chess.turn(), now);
    const result = myColor === 'w' ? '0-1' : '1-0';
    const winnerUserId = getOpponentId(room, user.id);

    db.prepare(
      `UPDATE rooms
       SET status = 'finished',
           result = ?,
           result_reason = 'resign',
           winner_user_id = ?,
           white_time_ms = ?,
           black_time_ms = ?,
           turn_started_at = NULL,
           draw_offer_by = NULL,
           version = version + 1,
           updated_at = ?,
           finished_at = ?
       WHERE id = ?`
    ).run(result, winnerUserId ?? null, whiteTimeMs, blackTimeMs, now, now, room.id);

    return db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
  });
}

function handleDrawAction(db, inviteToken, user, action, now = Date.now()) {
  if (!['offer', 'accept', 'decline'].includes(action)) {
    throw httpError(400, 'Ação de empate inválida.');
  }
  return runInTransaction(db, () => {
    const room = getRoomByToken(db, inviteToken);
    if (!room) throw httpError(404, 'Sala não encontrada.');
    const myColor = getParticipantColor(room, user.id);
    if (!myColor) throw httpError(403, 'Você não faz parte desta sala privada.');
    if (room.status !== 'active') throw httpError(409, 'A partida não está em andamento.');

    const opponentId = getOpponentId(room, user.id);
    if (action === 'offer') {
      if (room.draw_offer_by === opponentId) {
        // Já havia oferta do adversário: oferecer também aceita
        const chess = new Chess(room.fen);
        const { whiteTimeMs, blackTimeMs } = computeLiveClocks(room, chess.turn(), now);
        db.prepare(
          `UPDATE rooms
           SET status = 'finished', result = '1/2-1/2', result_reason = 'draw_agreed',
               winner_user_id = NULL, white_time_ms = ?, black_time_ms = ?,
               turn_started_at = NULL, draw_offer_by = NULL,
               version = version + 1, updated_at = ?, finished_at = ?
           WHERE id = ?`
        ).run(whiteTimeMs, blackTimeMs, now, now, room.id);
      } else {
        db.prepare(
          `UPDATE rooms SET draw_offer_by = ?, version = version + 1, updated_at = ? WHERE id = ?`
        ).run(user.id, now, room.id);
      }
    } else if (action === 'accept') {
      if (room.draw_offer_by !== opponentId) {
        throw httpError(409, 'Não há oferta de empate pendente do adversário.');
      }
      const chess = new Chess(room.fen);
      const { whiteTimeMs, blackTimeMs } = computeLiveClocks(room, chess.turn(), now);
      db.prepare(
        `UPDATE rooms
         SET status = 'finished', result = '1/2-1/2', result_reason = 'draw_agreed',
             winner_user_id = NULL, white_time_ms = ?, black_time_ms = ?,
             turn_started_at = NULL, draw_offer_by = NULL,
             version = version + 1, updated_at = ?, finished_at = ?
         WHERE id = ?`
      ).run(whiteTimeMs, blackTimeMs, now, now, room.id);
    } else if (action === 'decline') {
      if (!room.draw_offer_by) {
        return room;
      }
      db.prepare(
        `UPDATE rooms SET draw_offer_by = NULL, version = version + 1, updated_at = ? WHERE id = ?`
      ).run(now, room.id);
    }

    return db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
  });
}

function handleRematch(db, inviteToken, user, now = Date.now()) {
  return runInTransaction(db, () => {
    const room = getRoomByToken(db, inviteToken);
    if (!room) throw httpError(404, 'Sala não encontrada.');
    const myColor = getParticipantColor(room, user.id);
    if (!myColor) throw httpError(403, 'Você não faz parte desta sala privada.');
    if (room.status !== 'finished') {
      throw httpError(409, 'A revanche só fica disponível após o fim da partida.');
    }
    if (!room.white_user_id || !room.black_user_id) {
      throw httpError(409, 'É necessário ter dois jogadores para iniciar uma revanche.');
    }

    if (room.rematch_room_token) {
      const existingRematch = getRoomByToken(db, room.rematch_room_token);
      return { room, rematchRoom: existingRematch, created: false };
    }

    const opponentId = getOpponentId(room, user.id);
    if (!room.rematch_offer_by) {
      db.prepare(
        `UPDATE rooms SET rematch_offer_by = ?, version = version + 1, updated_at = ? WHERE id = ?`
      ).run(user.id, now, room.id);
      const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
      return { room: updated, rematchRoom: null, created: false };
    }

    if (room.rematch_offer_by === user.id) {
      return { room, rematchRoom: null, created: false };
    }

    if (room.rematch_offer_by === opponentId) {
      // Troca as cores na revanche
      const newId = crypto.randomUUID();
      const newToken = randomToken(24);
      const initialMs = room.time_control_sec * 1000;
      const chess = new Chess();
      const newWhite = room.black_user_id;
      const newBlack = room.white_user_id;
      const turnStartedAt = room.time_control_sec > 0 ? now : null;

      db.prepare(
        `INSERT INTO rooms (
          id, invite_token, creator_id, white_user_id, black_user_id, creator_color,
          time_control_sec, increment_sec, white_time_ms, black_time_ms, turn_started_at,
          status, fen, moves_json, parent_room_id, version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'swap', ?, ?, ?, ?, ?, 'active', ?, '[]', ?, 1, ?, ?)`
      ).run(
        newId,
        newToken,
        user.id,
        newWhite,
        newBlack,
        room.time_control_sec,
        room.increment_sec,
        initialMs,
        initialMs,
        turnStartedAt,
        chess.fen(),
        room.id,
        now,
        now
      );

      db.prepare(
        `UPDATE rooms
         SET rematch_room_token = ?, rematch_offer_by = NULL, version = version + 1, updated_at = ?
         WHERE id = ?`
      ).run(newToken, now, room.id);

      const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id);
      const rematchRoom = db.prepare('SELECT * FROM rooms WHERE id = ?').get(newId);
      return { room: updated, rematchRoom, created: true };
    }

    return { room, rematchRoom: null, created: false };
  });
}

function serializeRoomForUser(db, room, viewerUserId, onlineUserIds = new Set(), now = Date.now()) {
  const myColor = getParticipantColor(room, viewerUserId);
  const isParticipant = myColor !== null;

  // Privacidade: não-participantes só podem ver prévia de convite de sala ainda em espera
  if (!isParticipant && room.status !== 'waiting') {
    throw httpError(403, 'Esta sala privada já está ocupada por dois jogadores.');
  }

  const chess = new Chess(room.fen);
  const turn = chess.turn();
  const { whiteTimeMs, blackTimeMs } = computeLiveClocks(room, turn, now);
  const moves = safeJsonParse(room.moves_json, []);
  const lastMove = safeJsonParse(room.last_move_json, null);

  const white = getPublicUserSummary(db, room.white_user_id);
  const black = getPublicUserSummary(db, room.black_user_id);
  if (white) white.online = onlineUserIds.has(white.id);
  if (black) black.online = onlineUserIds.has(black.id);

  return {
    id: room.id,
    inviteToken: room.invite_token,
    status: room.status,
    myColor,
    canJoin: !isParticipant && room.status === 'waiting',
    timeControlSec: room.time_control_sec,
    incrementSec: room.increment_sec,
    whiteTimeMs,
    blackTimeMs,
    turn,
    inCheck: chess.isCheck(),
    fen: room.fen,
    moves: isParticipant ? moves : [],
    moveCount: moves.length,
    lastMove: isParticipant ? lastMove : null,
    white,
    black,
    result: room.result,
    resultReason: room.result_reason,
    winnerUserId: room.winner_user_id,
    drawOfferBy: isParticipant ? room.draw_offer_by : null,
    rematchOfferBy: isParticipant ? room.rematch_offer_by : null,
    rematchRoomToken: isParticipant ? room.rematch_room_token : null,
    version: room.version,
    createdAt: room.created_at,
    updatedAt: room.updated_at,
    finishedAt: room.finished_at,
    serverNow: now,
  };
}

function listUserRooms(db, userId, limit = 20) {
  const rows = db
    .prepare(
      `SELECT * FROM rooms
       WHERE white_user_id = ? OR black_user_id = ?
       ORDER BY
         CASE status WHEN 'active' THEN 0 WHEN 'waiting' THEN 1 ELSE 2 END,
         updated_at DESC
       LIMIT ?`
    )
    .all(userId, userId, limit);

  return rows.map((room) => {
    const checked = applyTimeoutIfExpired(db, room);
    const current = checked.room;
    const myColor = getParticipantColor(current, userId);
    const opponentId = getOpponentId(current, userId);
    const opponent = getPublicUserSummary(db, opponentId);
    const chess = new Chess(current.fen);
    const moves = safeJsonParse(current.moves_json, []);
    return {
      inviteToken: current.invite_token,
      status: current.status,
      myColor,
      turn: chess.turn(),
      isMyTurn: current.status === 'active' && chess.turn() === myColor,
      timeControlSec: current.time_control_sec,
      incrementSec: current.increment_sec,
      moveCount: moves.length,
      opponent,
      result: current.result,
      resultReason: current.result_reason,
      winnerUserId: current.winner_user_id,
      updatedAt: current.updated_at,
    };
  });
}

module.exports = {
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
};
