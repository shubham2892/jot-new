ALTER TABLE notes ADD COLUMN server_updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION set_server_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.server_updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notes_server_updated_at
  BEFORE INSERT OR UPDATE ON notes
  FOR EACH ROW EXECUTE FUNCTION set_server_updated_at();

CREATE INDEX idx_notes_user_server_updated
  ON notes(user_id, server_updated_at);
