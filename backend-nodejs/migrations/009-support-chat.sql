-- 009-support-chat.sql  (customer care chat between a customer and the admins)
--
-- support_conversations: one row per customer, created by their first message. Every admin sees all of them.
--                        *_last_read_id = id of the last message that side has seen (0 = none), used to count
--                        unread messages.
-- support_messages     : text messages only. sender_role tells the side (USER = the customer, ADMIN = the staff),
--                        sender_id the account.
--
-- Applied by hand on an existing database (synchronize=false), then re-run scripts/db/create-app-role.sql so the
-- application role gets DML on the two new tables:
--
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend-nodejs/migrations/009-support-chat.sql
--
-- Times are local wall-clock (timestamp without time zone), like tickets.created_at.
-- Idempotent. Rollback: DROP TABLE support_messages; DROP TABLE support_conversations;

BEGIN;

CREATE TABLE IF NOT EXISTS support_conversations (
  id                 UUID       PRIMARY KEY,
  user_id            UUID       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at         TIMESTAMP  NOT NULL,
  last_message_at    TIMESTAMP  NOT NULL,
  user_last_read_id  BIGINT     NOT NULL DEFAULT 0,
  admin_last_read_id BIGINT     NOT NULL DEFAULT 0,
  CONSTRAINT ux_support_conversations_user UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS ix_support_conversations_last_message_at ON support_conversations (last_message_at DESC);

CREATE TABLE IF NOT EXISTS support_messages (
  id              BIGSERIAL      PRIMARY KEY,
  conversation_id UUID           NOT NULL REFERENCES support_conversations (id) ON DELETE CASCADE,
  sender_role     VARCHAR(10)    NOT NULL,
  sender_id       UUID,          -- no FK: the message must survive the admin account
  content         VARCHAR(2000)  NOT NULL,
  created_at      TIMESTAMP      NOT NULL,
  CONSTRAINT ck_support_messages_sender_role CHECK (sender_role IN ('USER', 'ADMIN'))
);

CREATE INDEX IF NOT EXISTS ix_support_messages_conversation ON support_messages (conversation_id, id DESC);

COMMIT;
