# Stage 59 — Call history

## Added
- New authenticated member page at `/call-history`.
- Shows up to the latest 100 call sessions, newest first.
- Identifies incoming and outgoing calls, audio and video call types, and statuses (missed, no answer, declined, cancelled, completed, in progress).
- Shows the call date/time and duration when the database has both `answered_at` and `ended_at`.
- Each history row links back to the matching conversation.
- Summary counts for incoming, outgoing and missed incoming calls.
- Dashboard quick action linking to Call history.
- Refresh button plus automatic refresh while the page is open.

## Data and security
- Uses the existing `public.call_sessions` table and existing SELECT RLS policy.
- No database migration, Edge Function change, or LiveKit secret change is required.
- The page only queries call rows visible to the signed-in user under existing RLS. The peer's display name is read from `profiles`.

## Deployment
1. Replace the project files with this ZIP's contents.
2. Run `npm install` if needed.
3. Run `npm run build`.
4. Deploy the frontend.
5. Open the member Dashboard and select **Call history**, or visit `/call-history`.

## Notes
- The page reports what is stored in `call_sessions`. It does not infer a duration for calls without both timestamps.
- It displays the latest 100 records.
