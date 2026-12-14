-- SECURITY 14 Dec 2026 audit.
--
-- issue_invoice() is SECURITY DEFINER (runs with the owner's rights) and
-- Postgres grants EXECUTE on new functions to PUBLIC by default. Nothing
-- revoked it, so anyone holding the site's publishable key could call
-- /rest/v1/rpc/issue_invoice and issue a draft invoice (and burn an invoice
-- number from the unbroken HMRC sequence) if they knew its id. The admin
-- calls it with the secret key (service_role), which is unaffected.
revoke execute on function public.issue_invoice(uuid) from public, anon, authenticated;

-- invoice_counter has no row level security. Its table grants are already
-- revoked from anon/authenticated (0003), but turning RLS on as well means a
-- future grant can't silently expose it, and clears the Security Advisor.
alter table public.invoice_counter enable row level security;

-- Live check (14 Dec) showed these server-only tables still answering the
-- publishable key with an empty list rather than "permission denied", so the
-- 0003 revokes are not fully in effect. RLS is hiding the rows today; this
-- re-asserts the second layer. The app reads them only with the secret key.
revoke all on table public.leads             from anon, authenticated;
revoke all on table public.business_settings from anon, authenticated;
revoke all on table public.invoice_counter   from anon, authenticated;
revoke all on table public.audit_log         from anon, authenticated;
