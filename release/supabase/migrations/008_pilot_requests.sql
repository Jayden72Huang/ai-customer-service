-- Public intake is separate from customer accounts and domain ownership verification.
CREATE TABLE IF NOT EXISTS pilot_requests (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id UUID UNIQUE NOT NULL,
 payload_hash TEXT NOT NULL CHECK(length(payload_hash)=64),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 email TEXT NOT NULL CHECK(length(email) BETWEEN 3 AND 254),
 website TEXT NOT NULL CHECK(length(website)<=500),
 market TEXT NOT NULL CHECK(length(market)<=80),
 need TEXT NOT NULL CHECK(length(need) BETWEEN 8 AND 1800),
 consultation_volume TEXT NOT NULL CHECK(consultation_volume IN ('unknown','0-20','21-100','100+')),
 contact_consent BOOLEAN NOT NULL CHECK(contact_consent),
 source TEXT NOT NULL CHECK(source IN ('home','ecommerce','direct')),
 status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','reviewing','contacted','scoped','declined')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pilot_requests_recent ON pilot_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS pilot_requests_email ON pilot_requests(email,created_at DESC);
-- Serialize public submissions so retries and database-wide intake limits are atomic across instances.
CREATE OR REPLACE FUNCTION submit_pilot_request(p JSONB) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE existing pilot_requests; saved pilot_requests;
BEGIN
 PERFORM pg_advisory_xact_lock(762109830);
 SELECT * INTO existing FROM pilot_requests WHERE request_id=(p->>'requestId')::uuid;
 IF FOUND THEN
  IF existing.payload_hash<>p->>'fingerprint' THEN RAISE EXCEPTION USING ERRCODE='P0409',MESSAGE='This request reference was already used. Refresh before submitting a different request.'; END IF;
  RETURN jsonb_build_object('reference',existing.id,'status','received','createdAt',existing.created_at,'replayed',true);
 END IF;
 IF (SELECT count(*) FROM pilot_requests WHERE created_at>now()-interval '1 minute')>=40 OR
    (SELECT count(*) FROM pilot_requests WHERE email=p->>'email' AND created_at>now()-interval '1 hour')>=3 THEN
  RAISE EXCEPTION USING ERRCODE='P0429',MESSAGE='Too many requests. Please try again later.';
 END IF;
 INSERT INTO pilot_requests(request_id,payload_hash,name,email,website,market,need,consultation_volume,contact_consent,source)
 VALUES((p->>'requestId')::uuid,p->>'fingerprint',p->>'name',p->>'email',p->>'website',p->>'market',p->>'need',p->>'consultationVolume',true,p->>'source') RETURNING * INTO saved;
 RETURN jsonb_build_object('reference',saved.id,'status',saved.status,'createdAt',saved.created_at,'replayed',false);
END $$;
