ALTER TABLE usage_event ADD COLUMN delivery_target TEXT;

CREATE TRIGGER usage_event_terms_immutable BEFORE UPDATE OF outcome_id, provider, units, unit_price, currency ON usage_event
BEGIN SELECT RAISE(ABORT, 'Accepted usage terms are immutable'); END;

CREATE TRIGGER usage_event_immutable_delete BEFORE DELETE ON usage_event
BEGIN SELECT RAISE(ABORT, 'Accepted usage events are immutable'); END;
