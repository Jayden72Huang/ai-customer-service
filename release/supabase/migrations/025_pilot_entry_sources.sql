ALTER TABLE pilot_requests
  DROP CONSTRAINT pilot_requests_source_check,
  ADD CONSTRAINT pilot_requests_source_check
    CHECK (source IN ('home', 'ecommerce', 'direct', 'demo', 'guide', 'pricing', 'how-it-works'));
