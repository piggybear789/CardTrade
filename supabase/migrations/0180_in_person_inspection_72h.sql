-- The in-person cash-sale buyer inspection goes from 24 to 72 hours (product decision
-- 2026-11-30), the same as a trade. A slab whose cert number does not match can take a
-- day or more to check; the buyer's money is already held, so nothing lapses in the
-- meantime. The deadline is written in TypeScript (`IN_PERSON_INSPECTION_HOURS`,
-- domain/fulfilment/inspection.ts); this function feeds the chat copy and is pinned to
-- it by tests/unit/tradeClockAgreement.test.ts. Sales already in INSPECTION keep the
-- deadline they were given.
create or replace function cardtrade.in_person_inspection_hours()
returns integer
language sql
immutable
set search_path to 'cardtrade', 'pg_temp'
as $function$ select 72 $function$;

revoke all on function cardtrade.in_person_inspection_hours() from public, anon;
grant execute on function cardtrade.in_person_inspection_hours() to authenticated, service_role;
