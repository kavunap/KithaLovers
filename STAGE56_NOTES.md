# KithaLovers Stage 56 – Application-wide incoming calls

## What changed
- Added `src/components/messaging/GlobalIncomingCallManager.tsx` and mounted it in `src/App.tsx`.
- The global manager listens for `call_sessions` rows addressed to the signed-in user, regardless of the current route.
- It checks for a pending ringing call after the realtime channel subscribes, so an invitation created during page loading is not missed.
- Incoming calls can be accepted or declined from a global overlay.
- Accepted calls join the existing LiveKit room and can be ended from the global call window.
- The chat-level call controls remain responsible for starting calls and displaying the caller's waiting state. Receiver-side call rendering/token requests were disabled there to avoid duplicate rooms when the receiver happens to be on the same conversation page.

## Deployment
- No new database migration is required. This uses the existing Stage 55 `call_sessions` table, RLS policies, RPC functions, and `livekit-token` Edge Function.
- No new LiveKit credentials or Supabase secrets are required.
- Replace the application source with this Stage 56 project, install dependencies, run the production build, and deploy the frontend.
- Keep the already-deployed Stage 55 `livekit-token` Edge Function and Stage 55 SQL migration.

## Test
1. Sign in as Member A in Browser A and Member B in Browser B.
2. Ensure they are matched.
3. Leave Browser B on a page other than the conversation (for example, the dashboard or discovery page).
4. From Browser A, open the conversation and start an audio call.
5. Browser B should show the incoming-call overlay without navigating to the conversation.
6. Accept the call in Browser B; both browsers should join the same LiveKit room.
7. Repeat with video, then test decline and cancellation.

## Build verification note
The source package was updated, but a local production build could not be completed in the preparation environment because `npm ci` did not finish downloading dependencies before timeout. Run `npm ci` (or `npm install`) followed by `npm run build` in your development environment.
