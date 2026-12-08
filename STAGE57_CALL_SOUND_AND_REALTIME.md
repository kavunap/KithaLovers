# KithaLovers Stage 57 — Incoming call reliability and audio

## What changed

- Added a 2-second polling fallback for incoming calls and call status changes. Supabase Realtime remains enabled as the fast path.
- Re-checks call state when the browser tab becomes visible or receives focus.
- Added a browser-generated incoming ringtone while a call is ringing.
- Added an **Enable ringtone** control because browsers may block audio until a user gesture.
- Added LiveKit `StartAudio` controls in both caller and receiver call rooms to unlock remote audio playback when browser autoplay rules block it.
- Made LiveKit microphone publishing explicit with `audio={true}`.

## Deployment

1. Replace the Stage 56 project files with this project.
2. Run `npm install` and `npm run build`.
3. Deploy the frontend.
4. The existing `livekit-token` Edge Function, LiveKit credentials, and Stage 55 call schema remain in use.
5. No new database migration is normally required. If Realtime notifications are still not delivered, run `supabase/stage57_call_realtime_audio.sql` in the Supabase SQL Editor and verify that the diagnostic query returns `public.call_sessions`.

## Browser audio permissions

- Allow microphone access for the KithaLovers site in both browsers.
- Ensure the microphone is not muted in the LiveKit call toolbar.
- If the call screen shows **Tap to enable call sound**, click it once in that browser.
- Check that the browser tab and operating-system output volume are not muted.

The ringtone uses Web Audio and begins after the page has received a user gesture. Browsers do not permit websites to force-enable sound before user interaction.

## Validation

Test with two different authenticated accounts in two browsers:

1. Keep Browser A on a conversation and Browser B on another page.
2. Start a call in Browser A. Browser B should show the incoming call without refresh (polling fallback target: within about 2 seconds, subject to network latency).
3. Confirm the ringtone after enabling page audio.
4. Accept the call and click **Tap to enable call sound** if LiveKit presents it.
5. Confirm each browser has microphone permission, microphones are unmuted, and remote voice is audible.

Build verification was not completed in the preparation environment because `npm ci` timed out. Run the build in your project environment before deploying.
