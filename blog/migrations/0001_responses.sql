-- Reader responses and read counts. No email, IP or cookie is stored: only what a reader
-- types (name, text) and plain counters.

CREATE TABLE reads (
  post  TEXT    PRIMARY KEY,                      -- post slug, e.g. 2026/how-i-taught-claude-to-work-my-way
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0)
);

-- A reply has a parent (one level only: the Worker allows only a top-level parent).
-- Deleting a response deletes its replies.
CREATE TABLE responses (
  id         INTEGER PRIMARY KEY,
  post       TEXT    NOT NULL,
  parent_id  INTEGER REFERENCES responses (id) ON DELETE CASCADE,
  name       TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
  body       TEXT    NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  status     TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  is_author  INTEGER NOT NULL DEFAULT 0 CHECK (is_author IN (0, 1)),
  claps      INTEGER NOT NULL DEFAULT 0 CHECK (claps >= 0),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX responses_by_post ON responses (post, status);
CREATE INDEX responses_by_status ON responses (status, id);
CREATE INDEX responses_by_parent ON responses (parent_id);
