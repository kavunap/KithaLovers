# KithaLovers — Stage 22: Enhanced Profile Discovery

This project builds on the working Stage 21 project and keeps its existing features. Stage 22 improves discovery filters and recommends profiles with shared interests first.

## What's new

- Filter profiles by connection type (friendship, dating, or both).
- Filter by city or country.
- Filter by an interest keyword.
- Set a minimum and/or maximum age. Age is calculated from the member's saved date of birth; profiles without a date of birth won't appear when an age limit is applied.
- Optionally show verified profiles only. The badge still appears only when Stage 21's `verified_at` field is set by the approved verification workflow.
- Discovery ranks matching profiles by the number of shared interests, based on the interests saved for the signed-in member.
- Shows a shared-interest summary on the profile card and the number of profiles matching the current filters.
- Includes a one-click reset and responsive filter layout for mobile.

## Install / upgrade

1. Keep your working Stage 21 folder as a backup and extract this ZIP into a separate folder.
2. Copy your existing `.env.local` file into the new folder. Do not share it or commit it to source control.
3. Run:

   ```bash
   npm install
   npm run build
   ```

4. No new SQL migration is required for Stage 22. It uses the existing `profiles` fields (`birth_date`, `city`, `country`, `intent`, `verified_at`, and visibility/suspension fields) and the Stage 2 `profile_interests` / `interests` tables.
5. Deploy the updated frontend after `npm run build` succeeds.

## Test checklist

1. Sign in with a member account and open `/discover`.
2. Test each connection type and city/country filters.
3. Enter an interest keyword such as `music` and confirm only profiles with a matching interest remain.
4. Set minimum and maximum ages, then verify profiles outside the range are hidden. Confirm invalid ranges (minimum greater than maximum) show a warning.
5. Enable **Show verified profiles only** and confirm only profiles with an approved `verified_at` value appear.
6. Add interests to your own profile and confirm people with more shared interests appear first and display the shared-interest summary.
7. Use **Reset filters** and verify all filters clear.
8. Check the filter panel at desktop and mobile widths.

## Notes

- Recommendations are simple and transparent: they prioritize exact shared interest names; they do not guarantee compatibility.
- Existing request/match behavior, blocks, visibility rules, suspension filtering, and notification email invocation are retained.
- Keep the Stage 21 verification review process and its database security in place; do not award badges from browser-side code.

## Stage 23 — Favorites & Saved Profiles

1. Keep your working Stage 22 folder as a backup.
2. Copy your existing `.env.local` into this Stage 23 project.
3. Run `supabase/stage23_favorites.sql` in the Supabase SQL Editor **before** testing favorites.
4. Run `npm install` and `npm run build`, then `npm run dev`.
5. Sign in, open `/discover`, click the bookmark button on a profile, then open `/favorites` from the navigation. Remove and save again to test persistence.

Favorites are private (RLS owner-only SELECT/INSERT/DELETE), and are distinct from connection requests. Hidden, suspended, and blocked profiles are omitted from the saved-profile display. A favorite does not notify its owner. This stage does not change existing notification or matching migrations.


## Stage 24 — Profile Visitors & Activity Insights

1. Keep your existing `.env.local` configuration.
2. Run `supabase/stage24_profile_activity.sql` in Supabase SQL Editor after the Stage 23 migration.
3. Run `npm install`, `npm run build`, and `npm run dev`.
4. Open `/profile-activity` for counts, recent identifiable visitors, and the anonymous browsing toggle.
5. Open a member's full profile from Discover or My Favorites. Only full-profile visits are counted; viewing discovery cards is not tracked.

Privacy: anonymous browsing disables recording of new visits and hides existing identifiable visits from visitor lists while enabled. Existing aggregate counts may still include older visits. Visits are deduplicated for 30 minutes per visitor/profile. Favorites received is an aggregate only; it does not reveal who bookmarked you. Members can see only their own activity through the protected RPC.

## Stage 25 — Blocking and privacy management

**Review of Stage 24:** The existing `public.blocks` table, the chat **Block** button,
mutual block filtering in discovery/favorites/profile pages, and Stage 3 messaging
policies are retained. Stage 25 does not create a second block table or replace the
working block action.

1. Back up the Stage 24 project and database before applying changes.
2. Run `supabase/stage25_blocking_privacy.sql` in Supabase SQL Editor **after** the
   existing Stage 3, 23 and 24 migrations. It adds `profiles.connection_request_policy`,
   a block-aware profile/request/match policy, and insert checks for requests/favorites.
3. Copy `.env.local` from your working Stage 24 installation.
4. Run `npm install`, `npm run build`, then `npm run dev`.
5. Open `/blocked-users`. Block someone from a conversation or a member profile;
   confirm the member appears in the list and can be unblocked. Change the request
   preference to Nobody and test with a second account. Test blocked messages and
   requests using two accounts, including direct Supabase API calls.

**Privacy note:** Blocking hides member profiles, requests, matches and conversations
from regular member queries, but it does not delete old data. Previously sent email
notifications cannot be recalled. Other tables, RPCs, admin privileges and Edge
Functions should be reviewed separately before a public launch to ensure they do
not disclose blocked accounts or their information. Anonymous browsing settings
from Stage 24 remain separate.


## Stage 54 – Modularization Part 2

The administrator page implementations are grouped in `src/pages/AdminPages.tsx`. The shared navigation header is passed into these pages as a component prop, avoiding a circular import from the application router. The page components retain their existing data operations and UI.

## Stage 55 – Audio and video calling (LiveKit)

1. Install frontend dependencies with `npm install` (this also refreshes `package-lock.json`).
2. Apply `supabase/stage55_livekit_calls.sql` in the Supabase SQL editor after the existing messaging migrations.
3. Create a LiveKit Cloud project on the free Build plan at https://cloud.livekit.io/.
4. Deploy the `livekit-token` Edge Function:
   `supabase functions deploy livekit-token`
5. Set the function secrets (never put these in frontend `.env` files):
   - `LIVEKIT_URL` – the LiveKit server URL (wss://...)
   - `LIVEKIT_API_KEY` – LiveKit API key
   - `LIVEKIT_API_SECRET` – LiveKit API secret
   Example: `supabase secrets set LIVEKIT_URL=wss://YOUR-PROJECT.livekit.cloud LIVEKIT_API_KEY=YOUR_KEY LIVEKIT_API_SECRET=YOUR_SECRET`
6. Confirm `call_sessions` is included in the `supabase_realtime` publication. The migration attempts to add it automatically.

Calls are limited to the two authenticated members of the same unblocked match. Browser microphone/camera permissions are required. LiveKit Cloud Build is currently $0/month and its media transport allowance includes 5,000 WebRTC participant minutes, 100 concurrent connections, and 50 GB downstream transfer per month; quotas and pricing can change, so monitor usage in the LiveKit dashboard. This feature currently rings the recipient while they have the matching conversation open; app-wide incoming-call notifications and push notifications are a follow-on improvement.


## Stage 62 — Central Admin Command Center

Stage 62 extends the existing `/admin/dashboard` instead of creating a duplicate admin area. It retains the Stage 40 overview and adds aggregate operational metrics for registrations, recently active members, calls, paid memberships, pending membership payments, successful payment revenue, and failed email notifications. The activity chart now supports registrations, messages, calls, and membership revenue. A shortcut to membership payment review is also included.

### Upgrade

1. Keep a backup of the currently working Stage 61A project and your existing `.env.local` file. Extract this Stage 62 package into a separate working folder.
2. In Supabase SQL Editor, run `supabase/stage62_admin_command_center.sql` after the existing Stage 40, 48, 50, 55, and related migrations have been applied. The function expects the existing profiles, presence, calls, membership, payment, email log, reports, verification, and deletion-request tables.
3. Run `npm install` and `npm run build`.
4. Sign in with an account whose server-managed `app_metadata.role` is `admin`, then open `/admin/dashboard`.
5. Refresh the dashboard and verify the aggregate indicators and all four chart modes. Compare payment and call metrics against the corresponding admin pages and database records.

### Security and privacy

- The new analytics function is `SECURITY DEFINER`, fixes its search path, and checks the administrator role from the verified JWT on the server.
- It returns aggregate counts and totals only. It does not return message bodies, call room identifiers, participant identities, or individual presence rows.
- Presence counts are internal aggregate activity indicators; member-level online/last-seen privacy preferences are not changed.
- Revenue counts only successful membership transactions with a recorded `paid_at` timestamp. Pending payments are counted separately.
- No existing RLS policy, member workflow, payment workflow, or private conversation permission is changed by this migration.

### Stage 62 validation

- Confirm a non-admin account cannot load the dashboard analytics RPC.
- Confirm an administrator can load and manually refresh the dashboard.
- Confirm the registration, message, call, and revenue chart selectors all render.
- Confirm the pending reports, verification, deletion, and payment counts are consistent with their existing admin pages.
- Confirm member accounts still cannot read other members' private messages or call-session records.

## Stage 64 — Advanced Member Administration

Stage 64 upgrades `/admin/users` into a member administration workspace while retaining the existing account-suspension workflow. It adds member detail panels, account/verification/membership filters, pagination, CSV export, recent payment summaries, aggregate member activity, and guarded bulk suspension/reactivation. Bulk operations are limited to 50 accounts, require a reason for suspension, and cannot target the signed-in administrator account.

### Upgrade

1. Keep a backup of the working Stage 63 project and your `.env.local` file. Extract this Stage 64 ZIP into a separate folder and copy `.env.local` into it.
2. In Supabase SQL Editor, run `supabase/stage64_member_administration.sql` after Stages 9, 10, 21, 26, 48, 50, 62 and 63 have been applied.
3. Run `npm install` and `npm run build`.
4. Sign in with an account whose server-managed `app_metadata.role` is `admin` and open `/admin/users`.
5. Test directory search and filters, member detail panels, CSV export, single-account suspension/reactivation, and a small bulk operation using test accounts.
6. Open `/admin/audit-logs` and confirm suspension/reactivation and verification decisions are recorded.

### Data and security

- The new snapshot RPC is administrator-only and returns activity counts, subscription/payment summaries, the latest verification decision metadata, and an administrator-only last-activity timestamp. It does not return message bodies, call room details, payment references, or verification evidence paths.
- The bulk account RPC checks the admin JWT on the server, rejects self-targeting, validates every selected member, limits batches to 50, and requires a meaningful reason for suspension.
- Existing Stage 9 profile suspension guards and Stage 10 audit triggers remain responsible for enforcing and recording account status changes.
- Stage 64 extends the Stage 10 audit vocabulary and adds an audit trigger for approved/rejected profile verification decisions.
- Verification decisions continue to be processed through the existing `/admin/verifications` workflow. Membership payment approval continues to use the existing payment review workflow; Stage 64 only displays payment summaries.
- The directory loads the latest 500 member records. CSV export contains member identifiers and administrative activity fields; store exported files securely.

### Stage 64 validation

- Confirm a non-admin cannot call either Stage 64 RPC.
- Confirm admin detail panels show profile, activity, verification and membership/payment summaries from real records.
- Confirm private message bodies, call room identifiers, payment references and verification evidence paths are not returned by the snapshot RPC.
- Confirm a suspension requires a reason, cannot suspend the current administrator, and is reflected in discovery/account enforcement.
- Confirm reactivation clears the suspension reason and timestamp.
- Confirm bulk operations reject more than 50 IDs and reject unknown IDs.
- Confirm verification approvals/rejections and account suspension/reactivation appear in the admin audit log.
