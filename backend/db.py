import os
import sqlite3

from flask import g

# With DATABASE_URL (Neon Postgres) the app uses Postgres; without it, a local
# SQLite file next to this file (*.db is gitignored).
DATABASE_URL = os.getenv("DATABASE_URL")
DB_PATH = os.getenv("DATABASE_PATH", os.path.join(os.path.dirname(__file__), "judy.db"))

SQLITE_SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS budgets (
    user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    income_cents  INTEGER NOT NULL CHECK (income_cents >= 0),
    updated_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS necessities (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    amount_cents  INTEGER NOT NULL CHECK (amount_cents >= 0)
);
CREATE TABLE IF NOT EXISTS expenses (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
    category      TEXT NOT NULL,
    note          TEXT NOT NULL DEFAULT '',
    spent_on      TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS chat_messages_user_date
ON chat_messages (user_id, created_at);

CREATE TABLE IF NOT EXISTS commitments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description   TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'open'
                  CHECK (status IN ('open', 'completed', 'abandoned')),
    created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at  TEXT,
    due_date      TEXT
);

CREATE INDEX IF NOT EXISTS commitments_user_status
ON commitments (user_id, status);

CREATE TABLE IF NOT EXISTS habit_memories (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    habit           TEXT NOT NULL,
    description     TEXT NOT NULL DEFAULT '',
    confidence      REAL NOT NULL DEFAULT 0.5,
    first_observed  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_observed   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (user_id, habit)
);

CREATE INDEX IF NOT EXISTS habit_memories_user
ON habit_memories (user_id);

CREATE TABLE IF NOT EXISTS memory_reflections (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    last_reflected_at TEXT
);

"""

POSTGRES_SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS budgets (
    user_id       BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    income_cents  INTEGER NOT NULL CHECK (income_cents >= 0),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS necessities (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    amount_cents  INTEGER NOT NULL CHECK (amount_cents >= 0)
);
CREATE TABLE IF NOT EXISTS expenses (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
    category      TEXT NOT NULL,
    note          TEXT NOT NULL DEFAULT '',
    spent_on      DATE NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content     TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_user_date
ON chat_messages (user_id, created_at);

CREATE TABLE IF NOT EXISTS commitments (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description   TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'open'
                  CHECK (status IN ('open', 'completed', 'abandoned')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at  TIMESTAMPTZ,
    due_date      DATE
);

CREATE INDEX IF NOT EXISTS commitments_user_status
ON commitments (user_id, status);

CREATE TABLE IF NOT EXISTS habit_memories (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    habit           TEXT NOT NULL,
    description     TEXT NOT NULL DEFAULT '',
    confidence      DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    first_observed  TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_observed   TIMESTAMPTZ NOT NULL DEFAULT now(),
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (user_id, habit)
);

CREATE INDEX IF NOT EXISTS habit_memories_user
ON habit_memories (user_id);

CREATE TABLE IF NOT EXISTS memory_reflections (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    last_reflected_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS expenses_user_date ON expenses (user_id, spent_on);

-- Added after launch, so existing databases need the column too. No-op once it exists.
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
"""

if DATABASE_URL:
    import psycopg
    from psycopg.rows import dict_row

    IntegrityError = psycopg.errors.UniqueViolation
else:
    IntegrityError = sqlite3.IntegrityError


class Database:
    """Same small API for SQLite and Postgres. Write SQL with ? placeholders."""

    def __init__(self, conn, postgres):
        self.conn = conn
        self.postgres = postgres

    def execute(self, sql, params=()):
        if self.postgres:
            sql = sql.replace("?", "%s")
        return self.conn.execute(sql, params)

    def commit(self):
        self.conn.commit()

    def rollback(self):
        self.conn.rollback()

    def close(self):
        self.conn.close()


def connect():
    if DATABASE_URL:
        # prepare_threshold=None keeps this working through a connection pooler such as Neon's (PgBouncer).
        conn = psycopg.connect(DATABASE_URL, row_factory=dict_row, prepare_threshold=None)
        return Database(conn, postgres=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    # Cheap no-op once the tables exist; recreates them if judy.db is deleted while running.
    conn.executescript(SQLITE_SCHEMA)
    if "last_login_at" not in {row["name"] for row in conn.execute("PRAGMA table_info(users)")}:
        conn.execute("ALTER TABLE users ADD COLUMN last_login_at TEXT")
    return Database(conn, postgres=False)


def get_db():
    """One connection per request, closed automatically by close_db."""
    if "db" not in g:
        g.db = connect()
    return g.db


def close_db(_exception=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db(app):
    app.teardown_appcontext(close_db)
    if DATABASE_URL:
        with psycopg.connect(DATABASE_URL, prepare_threshold=None) as conn:
            conn.execute(POSTGRES_SCHEMA)
