DELETE FROM journey_posts WHERE id IN (
  SELECT id FROM journey_posts ORDER BY published_at DESC LIMIT 1
);
