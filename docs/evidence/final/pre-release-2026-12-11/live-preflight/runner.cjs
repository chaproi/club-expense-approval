"use strict";
const { createHash } = require('node:crypto');
const MARKER = 'MLIVE_PREFLIGHT_V1';
const target = Object.freeze({project:'cpe-se-course-2026',region:'asia-southeast1',job:'s981b09c9-migrate',database:'s981b09c9',socket:'/cloudsql/cpe-se-course-2026:asia-southeast1:s981b09c9-pg'});
const queries = {"schema": "WITH required(table_name, column_name) AS (VALUES\n  ('User','id'), ('User','email'), ('User','role'),\n  ('ExpenseRequest','id'), ('ExpenseRequest','requesterId'),\n  ('ExpenseRequest','assignedReviewerId'), ('ExpenseRequest','status'))\nSELECT NOT EXISTS (\n  SELECT 1 FROM required r WHERE NOT EXISTS (\n    SELECT 1 FROM information_schema.columns c\n    WHERE c.table_schema = 'public' AND c.table_name = r.table_name\n      AND c.column_name = r.column_name)) AS schema_ready", "reviewers": "WITH expected(email) AS (VALUES ('reviewer1@example.test'), ('reviewer2@example.test'))\nSELECT e.email, u.id IS NOT NULL AS account_exists, u.role::text AS observed_role,\n       coalesce(u.role::text = 'REVIEWER', false) AS reviewer_role_ok\nFROM expected e LEFT JOIN public.\"User\" u ON u.email = e.email ORDER BY e.email", "reviewer_summary": "WITH expected(email) AS (VALUES ('reviewer1@example.test'), ('reviewer2@example.test'))\nSELECT count(u.id) = 2 AND count(DISTINCT u.id) = 2\n       AND count(*) FILTER (WHERE u.role::text = 'REVIEWER') = 2 AS configured_reviewers_ok\nFROM expected e LEFT JOIN public.\"User\" u ON u.email = e.email", "assignments": "WITH final_account AS (\n  SELECT id, role::text AS role FROM public.\"User\" WHERE email = 'reviewer2@example.test'\n), checked AS (\n  SELECT r.id, r.status::text AS status,\n    coalesce(owner_user.role::text = 'REQUESTER', false) AS owner_role_ok,\n    coalesce(initial_user.role::text = 'REVIEWER', false) AS initial_role_ok,\n    coalesce(f.role = 'REVIEWER', false) AS configured_final_role_ok,\n    coalesce(r.\"assignedReviewerId\" <> r.\"requesterId\", false) AS initial_not_owner,\n    coalesce(r.\"assignedReviewerId\" <> f.id, false) AS initial_not_configured_final,\n    coalesce(r.\"requesterId\" <> f.id, false) AS owner_not_configured_final,\n    to_jsonb(r) ? 'finalReviewerId' AS final_column_present,\n    to_jsonb(r)->>'finalReviewerId' AS existing_final_id,\n    CASE WHEN to_jsonb(r)->>'finalReviewerId' IS NULL THEN true ELSE\n      coalesce(actual_final.role::text = 'REVIEWER'\n        AND actual_final.id <> r.\"requesterId\"\n        AND actual_final.id <> r.\"assignedReviewerId\"\n        AND actual_final.id = f.id, false) END AS existing_final_assignment_ok\n  FROM public.\"ExpenseRequest\" r\n  LEFT JOIN public.\"User\" owner_user ON owner_user.id = r.\"requesterId\"\n  LEFT JOIN public.\"User\" initial_user ON initial_user.id = r.\"assignedReviewerId\"\n  LEFT JOIN final_account f ON true\n  LEFT JOIN public.\"User\" actual_final ON actual_final.id = to_jsonb(r)->>'finalReviewerId'\n  WHERE r.status::text IN ('SUBMITTED', 'RETURNED')\n), results AS (\n  SELECT *, owner_role_ok AND initial_role_ok AND configured_final_role_ok\n    AND initial_not_owner AND initial_not_configured_final AND owner_not_configured_final\n    AND existing_final_assignment_ok AS assignment_ok\n  FROM checked\n)\nSELECT count(*) AS legacy_open_rows,\n       count(*) FILTER (WHERE NOT assignment_ok) AS invalid_legacy_open_rows,\n       count(*) FILTER (WHERE final_column_present AND existing_final_id IS NULL) AS open_rows_awaiting_final_assignment,\n       coalesce(jsonb_agg(jsonb_build_object(\n         'id', id, 'status', status, 'owner_role_ok', owner_role_ok,\n         'initial_role_ok', initial_role_ok, 'configured_final_role_ok', configured_final_role_ok,\n         'initial_not_owner', initial_not_owner, 'initial_not_configured_final', initial_not_configured_final,\n         'owner_not_configured_final', owner_not_configured_final,\n         'existing_final_assignment_ok', existing_final_assignment_ok\n       ) ORDER BY id) FILTER (WHERE NOT assignment_ok), '[]'::jsonb) AS violations\nFROM results"};
const sha256 = value => createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value,(_key,v)=>typeof v==='bigint'?v.toString():v);
const result = {marker:MARKER,payload_sha256:sha256(globalThis.__preflightPayload),started_at:new Date().toISOString(),status:'NOT VERIFIED',environment:{project:target.project,region:target.region,job:process.env.CLOUD_RUN_JOB,execution:process.env.CLOUD_RUN_EXECUTION,task_index:process.env.CLOUD_RUN_TASK_INDEX,attempt:process.env.CLOUD_RUN_TASK_ATTEMPT},schema_ready:false,all_queries_succeeded:false,rollback_sql_acknowledged:false,rollback_event_observed:false,commit_event_observed:false};
const sentinel = new Error('INTENTIONAL_PREFLIGHT_ROLLBACK');
let prisma,phase='environment',caughtSentinel=false;
const transactionEvents=[];
function guard(ok,code){if(!ok){const error=new Error(code);error.preflightCode=code;throw error;}}
function count(value){guard(typeof value==='bigint' && value>=0n,'INVALID_COUNT_TYPE');return value;}
async function main(){
 try {
  guard(process.env.CLOUD_RUN_JOB===target.job && /^s981b09c9-migrate-[a-z0-9]+$/.test(process.env.CLOUD_RUN_EXECUTION||''),'WRONG_JOB_ENVIRONMENT');
  guard(process.env.CLOUD_RUN_TASK_INDEX==='0','WRONG_TASK_INDEX');
  const raw=process.env.DATABASE_URL;
  guard(typeof raw==='string' && raw.length>0,'MISSING_RUNTIME_DATABASE_URL');
  let url;try{url=new URL(raw);}catch{guard(false,'INVALID_RUNTIME_DATABASE_URL');}
  guard(['postgresql:','postgres:'].includes(url.protocol),'WRONG_DATABASE_PROTOCOL');
  guard(decodeURIComponent(url.pathname)==='/'+target.database,'WRONG_DATABASE_NAME');
  guard(url.searchParams.getAll('host').length===1 && url.searchParams.get('host')===target.socket,'WRONG_CLOUD_SQL_SOCKET');
  result.environment.database_url_target_matches=true;
  result.environment.database=target.database;
  result.environment.cloud_sql_socket=target.socket;
  phase='prisma_runtime';
  const {PrismaClient,Prisma}=require('@prisma/client');
  guard(Prisma.prismaVersion.client==='6.19.3','UNEXPECTED_PRISMA_VERSION');
  result.prisma_client_version=Prisma.prismaVersion.client;
  prisma=new PrismaClient({datasources:{db:{url:raw}},errorFormat:'minimal',log:[{emit:'event',level:'query'}]});
  prisma.$on('query',event=>{
   const q=event.query.trim().replace(/;$/,'').toUpperCase();
   if(q==='ROLLBACK'||q==='COMMIT'||q==='SET TRANSACTION READ ONLY')transactionEvents.push(q);
  });
  phase='connect_transaction';
  try {
   await prisma.$transaction(async tx=>{
    // First callback SQL, before any table or identity SELECT.
    phase='set_read_only';
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    try {
     await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '15s'");
     await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '2s'");
     await tx.$executeRawUnsafe("SET LOCAL idle_in_transaction_session_timeout = '30s'");
     phase='identity';
     const identities=await tx.$queryRawUnsafe("SELECT current_database() AS database, current_schema() AS schema, current_setting('transaction_read_only') AS read_only, current_setting('transaction_isolation') AS isolation, current_setting('statement_timeout') AS statement_timeout, current_setting('lock_timeout') AS lock_timeout, inet_server_addr()::text AS server_address");
     guard(identities.length===1,'IDENTITY_ROW_COUNT');
     const identity=identities[0];
     guard(identity.database===target.database && identity.schema==='public','WRONG_DATABASE_IDENTITY');
     guard(identity.read_only==='on' && identity.isolation==='repeatable read','TRANSACTION_GUARD_FAILED');
     guard(identity.server_address===null,'CONNECTION_NOT_UNIX_SOCKET');
     guard(identity.statement_timeout==='15s' && identity.lock_timeout==='2s','TIMEOUT_GUARD_FAILED');
     result.database_identity={database:identity.database,schema:identity.schema,unix_socket_connection:true};
     result.transaction={read_only:identity.read_only,isolation:identity.isolation,statement_timeout:identity.statement_timeout,lock_timeout:identity.lock_timeout};
     phase='schema';
     const schema=await tx.$queryRawUnsafe(queries.schema);
     guard(schema.length===1 && schema[0].schema_ready===true,'SCHEMA_GUARD_FAILED');
     result.schema_ready=true;
     phase='reviewers';
     result.reviewers=await tx.$queryRawUnsafe(queries.reviewers);
     const reviewerSummary=await tx.$queryRawUnsafe(queries.reviewer_summary);
     guard(reviewerSummary.length===1 && typeof reviewerSummary[0].configured_reviewers_ok==='boolean','REVIEWER_RESULT_SHAPE');
     result.configured_reviewers_ok=reviewerSummary[0].configured_reviewers_ok;
     guard(result.reviewers.length===2 && result.reviewers.every(r=>['reviewer1@example.test','reviewer2@example.test'].includes(r.email) && typeof r.account_exists==='boolean' && typeof r.reviewer_role_ok==='boolean'),'REVIEWER_RESULT_SHAPE');
     phase='assignments';
     const rows=await tx.$queryRawUnsafe(queries.assignments);
     guard(rows.length===1,'ASSIGNMENT_RESULT_SHAPE');
     const row=rows[0];
     const total=count(row.legacy_open_rows),invalid=count(row.invalid_legacy_open_rows),awaiting=count(row.open_rows_awaiting_final_assignment);
     guard(invalid<=total && awaiting<=total && Array.isArray(row.violations),'ASSIGNMENT_RESULT_SHAPE');
     guard(BigInt(row.violations.length)===invalid,'VIOLATION_COUNT_MISMATCH');
     result.counts={legacy_open_rows:total,invalid_legacy_open_rows:invalid,open_rows_awaiting_final_assignment:awaiting};
     result.violations=row.violations;
     result.all_queries_succeeded=true;
     result.findings_pass=result.configured_reviewers_ok && result.reviewers.every(r=>r.account_exists && r.reviewer_role_ok && r.observed_role==='REVIEWER') && invalid===0n;
    } finally {
     // Explicit acknowledged server rollback, followed by sentinel so Prisma never commits.
     phase='rollback';
     await tx.$executeRawUnsafe('ROLLBACK');
     result.rollback_sql_acknowledged=true;
    }
    throw sentinel;
   },{isolationLevel:'RepeatableRead',maxWait:5000,timeout:80000});
   guard(false,'UNEXPECTED_TRANSACTION_RETURN');
  } catch(error){if(error!==sentinel)throw error;caughtSentinel=true;}
  result.rollback_event_observed=transactionEvents.includes('ROLLBACK');
  result.commit_event_observed=transactionEvents.includes('COMMIT');
  guard(caughtSentinel && result.rollback_sql_acknowledged && result.rollback_event_observed && !result.commit_event_observed,'ROLLBACK_NOT_VERIFIED');
  result.status=result.findings_pass?'PASS':'FAIL';
 } catch(error){
  result.status='NOT VERIFIED';
  result.failure={phase,code:typeof error.preflightCode==='string'?error.preflightCode:'RUNTIME_OR_QUERY_FAILURE'};
 } finally {
  if(prisma){try{await prisma.$disconnect();}catch{result.status='NOT VERIFIED';result.failure={phase:'disconnect',code:'DISCONNECT_FAILED'};}}
  result.finished_at=new Date().toISOString();
  // Nonzero failures would trigger inherited job retries. Business/verification status
  // is in the marker; handled failures terminate normally without intentional retries.
  console.log(MARKER+' '+json(result));
  process.exitCode=0;
 }
}
main().catch(()=>{console.log(MARKER+' '+json({marker:MARKER,status:'NOT VERIFIED',failure:{code:'UNHANDLED_RUNNER_FAILURE'}}));process.exitCode=0;});
