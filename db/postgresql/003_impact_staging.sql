-- Run only after team DB administrator approval. Existing tables untouched.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE bts_trio.impact_staging (
 dataset text NOT NULL, record_id text NOT NULL, source text NOT NULL,
 record_type text NOT NULL CHECK (record_type IN ('statistic','article_candidate')),
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(dataset,record_id)
);
CREATE TABLE bts_trio.impact_collection_runs (
 dataset text NOT NULL, checked_at timestamptz NOT NULL, payload jsonb NOT NULL,
 PRIMARY KEY(dataset,checked_at)
);
CREATE TABLE bts_trio.impact_staging_versions (
 dataset text NOT NULL, record_id text NOT NULL, content_hash text NOT NULL,
 payload jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(dataset,record_id,content_hash)
);
REVOKE ALL ON bts_trio.impact_staging,bts_trio.impact_collection_runs,bts_trio.impact_staging_versions FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON bts_trio.impact_staging TO bts_trio_app;
GRANT SELECT, INSERT ON bts_trio.impact_collection_runs,bts_trio.impact_staging_versions TO bts_trio_app;
COMMIT;
