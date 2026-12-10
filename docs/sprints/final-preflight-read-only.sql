-- Prepared 11 December 2026. NOT EXECUTED against a live database.
-- Run only through an already-authorized read-only PostgreSQL connection.
-- psql -X -v ON_ERROR_STOP=1 -f docs/sprints/final-preflight-read-only.sql
-- Use the approved connection mechanism; do not paste URLs/passwords into evidence.
-- No migrations, upgrade-reviewers, seed, reset, explicit table-lock statements or writes.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '2s';
SELECT current_timestamp AS observed_at, current_setting('transaction_read_only') AS read_only;

-- Guard only columns present in both baseline main and Final's schema.
-- Missing columns/permissions/errors mean NOT VERIFIED, never PASS.
WITH required(table_name, column_name) AS (VALUES
  ('User','id'), ('User','email'), ('User','role'),
  ('ExpenseRequest','id'), ('ExpenseRequest','requesterId'),
  ('ExpenseRequest','assignedReviewerId'), ('ExpenseRequest','status'))
SELECT NOT EXISTS (
  SELECT 1 FROM required r WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = r.table_name
      AND c.column_name = r.column_name)) AS schema_ready
\gset
\if :schema_ready

-- Exact configured-email semantics; do not normalize stored emails into a false match.
WITH expected(email) AS (VALUES ('reviewer1@example.test'), ('reviewer2@example.test'))
SELECT e.email, u.id IS NOT NULL AS account_exists, u.role::text AS observed_role,
       coalesce(u.role::text = 'REVIEWER', false) AS reviewer_role_ok
FROM expected e LEFT JOIN public."User" u ON u.email = e.email ORDER BY e.email;

WITH expected(email) AS (VALUES ('reviewer1@example.test'), ('reviewer2@example.test'))
SELECT count(u.id) = 2 AND count(DISTINCT u.id) = 2
       AND count(*) FILTER (WHERE u.role::text = 'REVIEWER') = 2 AS configured_reviewers_ok
FROM expected e LEFT JOIN public."User" u ON u.email = e.email;

-- Check legacy open rows against the planned reviewer2 final assignment.
-- to_jsonb safely observes finalReviewerId only if the actual row has that key;
-- it never references a nonexistent physical Final-schema column.
WITH final_account AS (
  SELECT id, role::text AS role FROM public."User" WHERE email = 'reviewer2@example.test'
), checked AS (
  SELECT r.id, r.status::text AS status,
    coalesce(owner_user.role::text = 'REQUESTER', false) AS owner_role_ok,
    coalesce(initial_user.role::text = 'REVIEWER', false) AS initial_role_ok,
    coalesce(f.role = 'REVIEWER', false) AS configured_final_role_ok,
    coalesce(r."assignedReviewerId" <> r."requesterId", false) AS initial_not_owner,
    coalesce(r."assignedReviewerId" <> f.id, false) AS initial_not_configured_final,
    coalesce(r."requesterId" <> f.id, false) AS owner_not_configured_final,
    to_jsonb(r) ? 'finalReviewerId' AS final_column_present,
    to_jsonb(r)->>'finalReviewerId' AS existing_final_id,
    CASE WHEN to_jsonb(r)->>'finalReviewerId' IS NULL THEN true ELSE
      coalesce(actual_final.role::text = 'REVIEWER'
        AND actual_final.id <> r."requesterId"
        AND actual_final.id <> r."assignedReviewerId"
        AND actual_final.id = f.id, false) END AS existing_final_assignment_ok
  FROM public."ExpenseRequest" r
  LEFT JOIN public."User" owner_user ON owner_user.id = r."requesterId"
  LEFT JOIN public."User" initial_user ON initial_user.id = r."assignedReviewerId"
  LEFT JOIN final_account f ON true
  LEFT JOIN public."User" actual_final ON actual_final.id = to_jsonb(r)->>'finalReviewerId'
  WHERE r.status::text IN ('SUBMITTED', 'RETURNED')
), results AS (
  SELECT *, owner_role_ok AND initial_role_ok AND configured_final_role_ok
    AND initial_not_owner AND initial_not_configured_final AND owner_not_configured_final
    AND existing_final_assignment_ok AS assignment_ok
  FROM checked
)
SELECT count(*) AS legacy_open_rows,
       count(*) FILTER (WHERE NOT assignment_ok) AS invalid_legacy_open_rows,
       count(*) FILTER (WHERE final_column_present AND existing_final_id IS NULL) AS open_rows_awaiting_final_assignment,
       coalesce(jsonb_agg(jsonb_build_object(
         'id', id, 'status', status, 'owner_role_ok', owner_role_ok,
         'initial_role_ok', initial_role_ok, 'configured_final_role_ok', configured_final_role_ok,
         'initial_not_owner', initial_not_owner, 'initial_not_configured_final', initial_not_configured_final,
         'owner_not_configured_final', owner_not_configured_final,
         'existing_final_assignment_ok', existing_final_assignment_ok
       ) ORDER BY id) FILTER (WHERE NOT assignment_ok), '[]'::jsonb) AS violations
FROM results;

-- Zero invalid rows alone is not PASS: require both reviewer account checks,
-- verified live environment identity, complete schema/query success and retained receipt.
-- Null/absent final assignment is expected on pre-upgrade rows, not proof of upgrade.
ROLLBACK;
\else
\echo 'NOT VERIFIED: required baseline schema columns unavailable; no row query executed.'
ROLLBACK;
\quit 3
\endif
