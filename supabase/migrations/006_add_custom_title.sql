-- Add custom_title column to notes table
ALTER TABLE notes ADD COLUMN custom_title text DEFAULT NULL;

-- Update upsert_notes RPC to handle custom_title
CREATE OR REPLACE FUNCTION upsert_notes(notes jsonb)
RETURNS jsonb AS $$
DECLARE
  note jsonb;
  existing record;
  conflicts jsonb := '[]'::jsonb;
BEGIN
  FOR note IN SELECT * FROM jsonb_array_elements(notes)
  LOOP
    SELECT * INTO existing FROM public.notes WHERE id = (note->>'id')::uuid;

    IF existing IS NULL THEN
      INSERT INTO public.notes (id, user_id, content, custom_title, created_at, updated_at, is_deleted, is_pinned, version)
      VALUES (
        (note->>'id')::uuid, (note->>'user_id')::uuid, note->>'content',
        note->>'custom_title',
        (note->>'created_at')::timestamptz, (note->>'updated_at')::timestamptz,
        (note->>'is_deleted')::boolean, COALESCE((note->>'is_pinned')::boolean, false),
        (note->>'version')::integer
      );
    ELSIF existing.version < (note->>'version')::integer THEN
      UPDATE public.notes SET
        content = note->>'content',
        custom_title = note->>'custom_title',
        updated_at = (note->>'updated_at')::timestamptz,
        is_deleted = (note->>'is_deleted')::boolean,
        is_pinned = COALESCE((note->>'is_pinned')::boolean, false),
        version = (note->>'version')::integer
      WHERE id = (note->>'id')::uuid;
    ELSE
      conflicts := conflicts || jsonb_build_object(
        'id', existing.id, 'version', existing.version,
        'server_updated_at', existing.server_updated_at
      );
    END IF;
  END LOOP;

  RETURN conflicts;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
