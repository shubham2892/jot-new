-- Image metadata table
-- Actual blobs are stored in Supabase Storage bucket "note-images".
-- This table tracks which images exist and maps them to notes/users.
CREATE TABLE images (
  id uuid PRIMARY KEY,
  note_id uuid NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  mime_type text NOT NULL,
  size integer NOT NULL,
  storage_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  server_updated_at timestamptz NOT NULL DEFAULT now()
);

-- Auto-set server_updated_at on insert/update
CREATE TRIGGER images_server_updated_at
  BEFORE INSERT OR UPDATE ON images
  FOR EACH ROW EXECUTE FUNCTION set_server_updated_at();

-- Indexes
CREATE INDEX idx_images_note_id ON images(note_id);
CREATE INDEX idx_images_user_id ON images(user_id);

-- Enable RLS
ALTER TABLE images ENABLE ROW LEVEL SECURITY;

-- Users can CRUD their own images
CREATE POLICY "Users can view own images"
  ON images FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own images"
  ON images FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own images"
  ON images FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own images"
  ON images FOR DELETE
  USING (auth.uid() = user_id);
