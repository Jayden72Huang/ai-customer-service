CREATE TABLE widget_ai_moderation (
  message_id UUID PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  input_action TEXT NOT NULL CHECK (input_action IN ('allow','block','review','unavailable')),
  input_request_id TEXT,
  output_action TEXT CHECK (output_action IN ('allow','block','review','unavailable')),
  output_request_id TEXT,
  answer_message_id UUID UNIQUE REFERENCES messages(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((input_action = 'unavailable') = (input_request_id IS NULL)),
  CHECK ((output_request_id IS NOT NULL) = COALESCE(output_action <> 'unavailable', false)),
  CHECK (output_action IS NULL OR input_action = 'allow'),
  CHECK (answer_message_id IS NULL OR output_action IS NOT DISTINCT FROM 'allow')
);
