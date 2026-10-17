-- NBME self-assessment review exports (myquestions/*-blockN-review.json).
-- Personal answer history: RLS on with no policies, so only the service role reads/writes.

CREATE TABLE IF NOT EXISTS nbme_items (
  item_id TEXT PRIMARY KEY,
  item_key TEXT,
  form TEXT NOT NULL,
  block INTEGER NOT NULL,
  qnum INTEGER NOT NULL,
  stem TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_answer TEXT NOT NULL,
  your_answer TEXT,
  rationale TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (form, block, qnum)
);

ALTER TABLE nbme_items ENABLE ROW LEVEL SECURITY;
