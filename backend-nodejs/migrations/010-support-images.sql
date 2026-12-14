-- 010-support-images.sql  (pictures in the customer care chat, needs 009-support-chat.sql)
--
-- image_key: object key in the PRIVATE bucket (MINIO_PRIVATE_BUCKET), NULL = text only. Never a public URL: the
--            picture is served by the backend, after checking that the reader is the customer or an admin.
-- A message has a text, a picture or both; content is '' for a picture alone.
--
-- No new table, so scripts/db/create-app-role.sql does not have to be run again:
--
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/010-support-images.sql
--
-- Idempotent. Rollback: ALTER TABLE support_messages DROP COLUMN image_key; (also drops the constraint)

BEGIN;

ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS image_key VARCHAR(100);

ALTER TABLE support_messages DROP CONSTRAINT IF EXISTS ck_support_messages_not_empty;
ALTER TABLE support_messages ADD CONSTRAINT ck_support_messages_not_empty CHECK (content <> '' OR image_key IS NOT NULL);

COMMIT;
