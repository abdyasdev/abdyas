-- Claps on a post: a plain counter like reads (claps on a response stay in responses.claps).

CREATE TABLE post_claps (
  post  TEXT    PRIMARY KEY,                      -- post slug, as in reads
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0)
);
