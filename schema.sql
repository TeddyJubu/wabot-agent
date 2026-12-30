PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS records (
    kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(kind,id)
);
CREATE TABLE IF NOT EXISTS inbound (
    id TEXT PRIMARY KEY, chat TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
    received_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS turns (
    id INTEGER PRIMARY KEY, session TEXT NOT NULL, prompt TEXT NOT NULL, source TEXT NOT NULL,
    kind TEXT NOT NULL, input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS turns_session_id ON turns(session, id);
CREATE TABLE IF NOT EXISTS operator_sessions (
    token TEXT PRIMARY KEY, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY, recipient TEXT NOT NULL, message TEXT NOT NULL, due_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS research_jobs (
    id INTEGER PRIMARY KEY,
    prompt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    result TEXT CHECK(result IS NULL OR json_valid(result)),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
