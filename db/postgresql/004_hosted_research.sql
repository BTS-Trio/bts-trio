-- Apply once to the configured shared PostgreSQL database before enabling
-- BTS_TRIO_ENABLE_HOSTED_RESEARCH=1. No existing bts_trio data is changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE SCHEMA IF NOT EXISTS bts_review;
REVOKE ALL ON SCHEMA bts_review FROM PUBLIC;
CREATE TABLE IF NOT EXISTS bts_review.schema_version (
    id integer PRIMARY KEY CHECK(id=1), version integer NOT NULL);
CREATE TABLE IF NOT EXISTS bts_review.records (
    id text PRIMARY KEY, body text NOT NULL, revision integer NOT NULL,
    hash text NOT NULL, updated_at text NOT NULL);
CREATE TABLE IF NOT EXISTS bts_review.versions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    record_id text NOT NULL REFERENCES bts_review.records(id),
    revision integer NOT NULL, body text NOT NULL, created_at text NOT NULL,
    UNIQUE(record_id,revision));
CREATE TABLE IF NOT EXISTS bts_review.candidates (id text PRIMARY KEY, body text NOT NULL);
CREATE TABLE IF NOT EXISTS bts_review.drafts (id text PRIMARY KEY, body text NOT NULL);
CREATE TABLE IF NOT EXISTS bts_review.reviews (
    id text PRIMARY KEY, entity_type text NOT NULL, entity_id text NOT NULL,
    body text NOT NULL, created_at text NOT NULL,
    seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE);
CREATE INDEX IF NOT EXISTS reviews_entity ON bts_review.reviews(entity_type,entity_id,seq DESC);
CREATE TABLE IF NOT EXISTS bts_review.audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event text NOT NULL, body text NOT NULL, created_at text NOT NULL);
CREATE TABLE IF NOT EXISTS bts_review.jobs (id text PRIMARY KEY, body text NOT NULL);
-- Draft revisions preserve the complete edited text and author label.
CREATE TABLE IF NOT EXISTS bts_review.draft_versions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    draft_id text NOT NULL REFERENCES bts_review.drafts(id),
    body text NOT NULL, created_at text NOT NULL);
INSERT INTO bts_review.schema_version VALUES(1,1) ON CONFLICT(id) DO NOTHING;
REVOKE ALL ON ALL TABLES IN SCHEMA bts_review FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA bts_review FROM PUBLIC;
COMMIT;
