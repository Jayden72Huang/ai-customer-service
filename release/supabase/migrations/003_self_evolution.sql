-- 003: Self-evolution system — quality scoring, evolution tracking, monitoring

-- =========================
-- 1. Knowledge Documents (missing migration — already used in code)
-- =========================
CREATE TABLE IF NOT EXISTS knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  parent_id UUID REFERENCES knowledge_documents(id) ON DELETE SET NULL,
  changes_summary TEXT,
  source TEXT NOT NULL DEFAULT 'upload',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kdoc_site ON knowledge_documents(site_id, version DESC);

-- =========================
-- 2. Response Quality Scores
-- =========================
CREATE TABLE IF NOT EXISTS response_quality_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_log_id UUID NOT NULL REFERENCES interaction_logs(id) ON DELETE CASCADE,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  overall_score REAL NOT NULL CHECK (overall_score BETWEEN 0 AND 1),
  relevance_score REAL CHECK (relevance_score BETWEEN 0 AND 1),
  completeness_score REAL CHECK (completeness_score BETWEEN 0 AND 1),
  tone_score REAL CHECK (tone_score BETWEEN 0 AND 1),
  knowledge_hit_ids UUID[] DEFAULT '{}',
  knowledge_doc_version INTEGER,
  signals JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rqs_site ON response_quality_scores(site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rqs_interaction ON response_quality_scores(interaction_log_id);

-- =========================
-- 3. Evolution Events (timeline)
-- =========================
CREATE TABLE IF NOT EXISTS evolution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'knowledge_evolved', 'qa_added', 'qa_approved', 'qa_rejected',
    'quality_alert', 'gap_detected', 'classifier_updated',
    'knowledge_decayed', 'policy_tuned'
  )),
  description TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evo_site ON evolution_events(site_id, created_at DESC);

-- =========================
-- 4. Quality Snapshots (daily aggregates)
-- =========================
CREATE TABLE IF NOT EXISTS quality_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  avg_quality_score REAL,
  total_interactions INTEGER NOT NULL DEFAULT 0,
  escalation_count INTEGER NOT NULL DEFAULT 0,
  resolution_rate REAL,
  category_scores JSONB DEFAULT '{}',
  top_gaps JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(site_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_qs_site ON quality_snapshots(site_id, snapshot_date DESC);

-- =========================
-- 5. Extend interaction_logs
-- =========================
ALTER TABLE interaction_logs ADD COLUMN IF NOT EXISTS quality_score REAL;
ALTER TABLE interaction_logs ADD COLUMN IF NOT EXISTS knowledge_hit_ids UUID[] DEFAULT '{}';
ALTER TABLE interaction_logs ADD COLUMN IF NOT EXISTS knowledge_doc_version INTEGER;
ALTER TABLE interaction_logs ADD COLUMN IF NOT EXISTS conversation_turn_number INTEGER DEFAULT 1;
ALTER TABLE interaction_logs ADD COLUMN IF NOT EXISTS had_reask BOOLEAN DEFAULT false;

-- =========================
-- 6. Extend knowledge_entries
-- =========================
ALTER TABLE knowledge_entries ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;
ALTER TABLE knowledge_entries ADD COLUMN IF NOT EXISTS hit_count_30d INTEGER NOT NULL DEFAULT 0;
ALTER TABLE knowledge_entries ADD COLUMN IF NOT EXISTS avg_quality_when_used REAL;

-- =========================
-- 7. Extend learning_suggestions
-- =========================
ALTER TABLE learning_suggestions ADD COLUMN IF NOT EXISTS suggestion_type TEXT NOT NULL DEFAULT 'new_qa'
  CHECK (suggestion_type IN ('new_qa', 'rewrite_qa', 'update_classifier', 'knowledge_decay'));
ALTER TABLE learning_suggestions ADD COLUMN IF NOT EXISTS context JSONB DEFAULT '{}';
ALTER TABLE learning_suggestions ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'medium'
  CHECK (priority IN ('low', 'medium', 'high', 'critical'));
