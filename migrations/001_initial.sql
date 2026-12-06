CREATE TABLE IF NOT EXISTS customer (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS catalogue (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer(id), name TEXT NOT NULL,
  is_demo INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, scanned_at TEXT
);
CREATE TABLE IF NOT EXISTS product (
  id TEXT PRIMARY KEY, catalogue_id TEXT NOT NULL REFERENCES catalogue(id), row_number INTEGER NOT NULL,
  data TEXT NOT NULL, original_data TEXT NOT NULL, UNIQUE(catalogue_id, row_number)
);
CREATE TABLE IF NOT EXISTS detected_issue (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES product(id), field TEXT NOT NULL, type TEXT NOT NULL,
  severity TEXT NOT NULL, explanation TEXT NOT NULL, original TEXT NOT NULL, detected_at TEXT NOT NULL,
  UNIQUE(product_id, field, type, original)
);
CREATE TABLE IF NOT EXISTS repair_attempt (
  id TEXT PRIMARY KEY, issue_id TEXT NOT NULL REFERENCES detected_issue(id), proposal TEXT NOT NULL,
  engine TEXT NOT NULL, created_at TEXT NOT NULL, decision TEXT
);
CREATE INDEX IF NOT EXISTS attempt_issue ON repair_attempt(issue_id);
CREATE TABLE IF NOT EXISTS verification_result (
  repair_id TEXT PRIMARY KEY REFERENCES repair_attempt(id), status TEXT NOT NULL, evidence TEXT NOT NULL,
  checked_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accepted_outcome (
  id TEXT PRIMARY KEY, repair_id TEXT NOT NULL UNIQUE REFERENCES repair_attempt(id),
  issue_id TEXT NOT NULL UNIQUE REFERENCES detected_issue(id),
  product_id TEXT NOT NULL REFERENCES product(id), catalogue_id TEXT NOT NULL REFERENCES catalogue(id),
  customer_id TEXT NOT NULL REFERENCES customer(id), field TEXT NOT NULL,
  before_value TEXT NOT NULL, after_value TEXT NOT NULL, evidence TEXT NOT NULL, verified_at TEXT NOT NULL,
  accepted_at TEXT NOT NULL, outcome_hash TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS outcome_catalogue ON accepted_outcome(catalogue_id);
CREATE TABLE IF NOT EXISTS usage_event (
  id TEXT PRIMARY KEY, outcome_id TEXT NOT NULL UNIQUE REFERENCES accepted_outcome(id),
  provider TEXT NOT NULL, units INTEGER NOT NULL CHECK(units = 1), unit_price INTEGER NOT NULL CHECK(unit_price > 0),
  currency TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending', external_id TEXT UNIQUE, error TEXT,
  first_sent_at INTEGER, submitted_at TEXT, lease_until INTEGER, lease_token TEXT
);
CREATE INDEX IF NOT EXISTS usage_queue ON usage_event(provider, status, lease_until);
CREATE TABLE IF NOT EXISTS billing_account (
  customer_id TEXT PRIMARY KEY REFERENCES customer(id), stripe_customer_id TEXT NOT NULL UNIQUE,
  stripe_price_id TEXT NOT NULL, stripe_subscription_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS processed_webhook (
  id TEXT PRIMARY KEY, event_type TEXT NOT NULL, processed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY, catalogue_id TEXT REFERENCES catalogue(id), action TEXT NOT NULL,
  detail TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS accepted_outcome_immutable_update BEFORE UPDATE ON accepted_outcome
BEGIN SELECT RAISE(ABORT, 'Accepted outcomes are immutable'); END;
CREATE TRIGGER IF NOT EXISTS accepted_outcome_immutable_delete BEFORE DELETE ON accepted_outcome
BEGIN SELECT RAISE(ABORT, 'Accepted outcomes are immutable'); END;
CREATE TRIGGER IF NOT EXISTS audit_log_immutable_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'Audit events are immutable'); END;
CREATE TRIGGER IF NOT EXISTS audit_log_immutable_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'Audit events are immutable'); END;
