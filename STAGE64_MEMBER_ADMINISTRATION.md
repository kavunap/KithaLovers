# KithaLovers Stage 64 — Advanced Member Administration

## Upgrade

1. Back up the working Stage 63 project and `.env.local`.
2. Extract this package into a separate folder and copy `.env.local` into it.
3. In Supabase SQL Editor, run `supabase/stage64_member_administration.sql` after Stages 9, 10, 21, 26, 48, 50, 62 and 63.
4. Run `npm install` and `npm run build`.
5. Sign in with an account whose server-managed `app_metadata.role` is `admin` and open `/admin/users`.

## Included

- Searchable, filterable member directory with pagination.
- Account, verification and membership filters.
- Member details with profile, activity-count, verification, subscription and recent payment summaries.
- CSV export of the filtered member directory.
- Single and bulk account suspension/reactivation (maximum 50 accounts per operation).
- Server-side admin authorization, self-target protection and required suspension reason.
- Audit events for account suspension/reactivation and verification approvals/rejections.

## Privacy and security

The member snapshot RPC returns aggregate activity counts and selected administrative metadata only. It does not return private message bodies, call room identifiers, payment references, or verification evidence paths. Verification review and membership payment decisions continue to use their existing dedicated admin pages. Exported CSV files contain member identifiers and must be stored securely.

## Validation

- Non-admin users must be denied by both Stage 64 RPCs.
- Verify directory filters, member details and CSV export.
- Test suspension and reactivation using test accounts; confirm audit entries.
- Confirm suspension requires a reason, prevents self-targeting, and rejects more than 50 IDs.
- Confirm verification approvals/rejections are visible in `/admin/audit-logs`.
