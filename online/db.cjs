'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function openDatabase(dbPath) {
  const target = dbPath || path.join(__dirname, 'data', 'roque-online.sqlite');
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }

  const db = new DatabaseSync(target);
  if (target !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE,
      password_hash TEXT,
      google_sub TEXT UNIQUE,
      display_name TEXT,
      country_code TEXT,
      avatar_data TEXT,
      initial_rating INTEGER,
      rating_provisional INTEGER NOT NULL DEFAULT 1,
      profile_completed INTEGER NOT NULL DEFAULT 0,
      profile_created_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS oauth_states (
      state_hash TEXT PRIMARY KEY,
      browser_nonce_hash TEXT NOT NULL,
      redirect_to TEXT NOT NULL DEFAULT '/',
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_oauth_states_expires_at ON oauth_states(expires_at);

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      invite_token TEXT NOT NULL UNIQUE,
      creator_id TEXT NOT NULL,
      white_user_id TEXT,
      black_user_id TEXT,
      creator_color TEXT NOT NULL,
      time_control_sec INTEGER NOT NULL DEFAULT 0,
      increment_sec INTEGER NOT NULL DEFAULT 0,
      white_time_ms INTEGER NOT NULL DEFAULT 0,
      black_time_ms INTEGER NOT NULL DEFAULT 0,
      turn_started_at INTEGER,
      status TEXT NOT NULL,
      result TEXT,
      result_reason TEXT,
      winner_user_id TEXT,
      fen TEXT NOT NULL,
      moves_json TEXT NOT NULL DEFAULT '[]',
      last_move_json TEXT,
      draw_offer_by TEXT,
      rematch_offer_by TEXT,
      rematch_room_token TEXT,
      parent_room_id TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      finished_at INTEGER,
      FOREIGN KEY (creator_id) REFERENCES users(id),
      FOREIGN KEY (white_user_id) REFERENCES users(id),
      FOREIGN KEY (black_user_id) REFERENCES users(id),
      FOREIGN KEY (winner_user_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_rooms_white ON rooms(white_user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_rooms_black ON rooms(black_user_id, updated_at DESC);
  `);

  function purgeExpired(now = Date.now()) {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    db.prepare('DELETE FROM oauth_states WHERE expires_at <= ? OR used_at IS NOT NULL').run(now - 60_000);
  }

  return { db, purgeExpired };
}

module.exports = { openDatabase };
