# Stage 69 — Unified Administrator Audit Center

## Purpose
Bring standard administrator moderation, member-administration, incident and platform-configuration events into one searchable, exportable audit feed.

## Changes
- Adds `public.admin_unified_audit_log(p_limit)`, an administrator-only, read-only RPC.
- Combines `admin_audit_logs` and `platform_configuration_audit`.
- Adds a descending timestamp index to platform configuration audit records.
- Updates `/admin/audit-logs` with source filtering, action filtering, date filtering, search, source summaries and CSV export.
- Caps each feed response at 5,000 records; the page requests the newest 2,000.

## Privacy and security boundaries
- The RPC checks the trusted `app_metadata.role = admin` claim in the database.
- The RPC is not executable by `PUBLIC` or `anon`; authenticated callers are still checked inside the function.
- No direct table grants or RLS policies are relaxed.
- Message-investigation audit records are intentionally excluded. They remain visible only in the existing master-administrator Message Access workspace.
- No message bodies, attachments, voice notes, call media, credentials or payment references are included.

## Apply and test
1. Apply `supabase/stage69_unified_admin_audit_center.sql` to the connected Supabase project after Stage 68.
2. Run `npm install` if needed, then `npm run build`.
3. Test `/admin/audit-logs` as an administrator: verify existing moderation/incident events and platform-configuration changes appear, source/action/date/search filters work, and CSV export contains the filtered records.
4. Confirm a non-admin cannot access the RPC and that message-investigation audit data remains confined to the Message Access workspace.

This migration is supplied for review and local testing. It has not been applied to the live Supabase project and no Vercel deployment has been performed.
