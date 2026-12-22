-- Review and apply separately. No automatic production migration.
CREATE TABLE IF NOT EXISTS report_snapshots (
  id UUID PRIMARY KEY,
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_report_snapshot_owner ON report_snapshots(owner_id, site_id, created_at DESC);
CREATE OR REPLACE FUNCTION report_snapshot_reject_update() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Report snapshots are immutable; create a new snapshot';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS report_snapshot_immutable ON report_snapshots;
CREATE TRIGGER report_snapshot_immutable BEFORE UPDATE ON report_snapshots
  FOR EACH ROW EXECUTE FUNCTION report_snapshot_reject_update();

CREATE TABLE IF NOT EXISTS report_access_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id UUID NOT NULL REFERENCES report_snapshots(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('json', 'csv', 'md')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_report_access_snapshot ON report_access_events(snapshot_id, created_at DESC);
