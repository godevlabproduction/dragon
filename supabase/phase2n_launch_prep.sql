-- Phase 2n: launch prep (applied 2026-08-01 via Management API).
-- First App Store/Play submission ships with no monetization: every account
-- (existing + new) is unconditionally full-access. subscription_tier/status
-- columns and RLS stay in place so paid tiers can be reintroduced later
-- without a schema change.
alter table profiles alter column subscription_tier set default 'premium';
alter table profiles alter column subscription_status set default 'active';
update profiles set subscription_tier = 'premium', subscription_status = 'active'
  where subscription_tier <> 'premium' or subscription_status <> 'active';
