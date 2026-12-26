# KithaLovers Stage 66 — Safety & Moderation

## Included
- Adds `/admin/message-access`, a case-based workspace for authorized message investigations.
- The master message-access administrator is identified by the authenticated Supabase Auth email `pkavuna@gmail.com`.
- The master account can grant/revoke message-reading access for registered accounts, optionally with an expiry, and review the access audit trail.
- Authorized investigators must provide an open/investigating report ID, select a conversation associated with the reported member, and provide a case-specific reason before message text is returned.
- Every message retrieval records actor, report, conversation, reason, timestamp and number of messages returned. The audit does not store message bodies.
- Existing participant message RLS remains unchanged. Investigators receive no direct cross-member SELECT permission; cross-member reads are only through the audited security-definer RPC.
- The workspace returns text messages only; attachments, voice notes, call media and deleted messages are not exposed.

## Installation
1. Back up the Supabase database.
2. In Supabase Dashboard → SQL Editor, run `supabase/stage66_safety_moderation.sql` after Stage 65.
3. Replace the application files with this Stage 66 package and deploy the frontend.
4. Sign in to KithaLovers with the exact master account email `pkavuna@gmail.com`.
5. Open Admin Dashboard → Message access. Grant an investigator's registered email, enter a meaningful reason, and optionally set an expiry.

## Verification checklist
- Master account can open the page, grant access, revoke access and inspect audit entries.
- A non-master account cannot grant or revoke access.
- An ungranted account receives an authorization error from the case RPCs.
- An authorized investigator can find conversations for an open or investigating report and read messages only after entering a reason.
- A resolved/dismissed or unknown report cannot be used for message investigation.
- A conversation not involving the reported member is rejected.
- Revoke an investigator grant and verify subsequent message access is denied.
- Normal conversation participants continue to use their existing messaging experience.

## Important
- The master email is checked against `auth.users.email` on the server; changing a profile display field cannot grant master rights.
- Message reads are sensitive. Grant access only to named investigators who need it for a legitimate safety case, and use expiry where possible.
- SQL migration is required. Frontend files alone do not enforce the access controls.
