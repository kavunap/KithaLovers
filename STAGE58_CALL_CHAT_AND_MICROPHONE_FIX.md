# Stage 58 — Accepted calls open the chat and both participants join one call room

## Changes
- The global incoming-call manager now handles ringing, ringtone, accept/decline, and incoming-call polling.
- When the receiver accepts, the app navigates to `/messages/<match_id>`.
- The conversation's `ChatCallControls` now loads an already-accepted call when the receiver arrives, and opens the LiveKit room for either participant (caller or receiver).
- This avoids the previous split implementation where the caller's LiveKit room lived in the chat but the receiver's room lived in a separate global overlay.
- Added visible media-device and LiveKit error messages to help identify blocked microphone/camera permissions.

## Deployment
1. Replace the project files with this ZIP.
2. Run `npm install` if dependencies need restoring.
3. Run `npm run build`.
4. Deploy the updated frontend.

No SQL migration or LiveKit Edge Function secret changes are required. The existing `livekit-token` Edge Function and `call_sessions` schema are retained.

## Test
1. Sign in with account A in one browser and account B in another.
2. From A's conversation, start a video call.
3. On B, accept the incoming call. B should navigate to `/messages/<match_id>`.
4. Both sides should see the call interface in the same conversation.
5. Allow microphone and camera access in both browsers. In the call controls, ensure the microphone is not muted.
6. If remote sound is blocked by browser autoplay protection, click **Tap to enable call sound**.
7. Test speaking in both directions. Check that the browser's microphone input is the intended device and the operating-system input level is not muted.

## Audio notes
LiveKit's `LiveKitRoom audio={true}` publishes the local microphone after the room's signaling connection; `RoomAudioRenderer` renders subscribed remote audio. The UI now reports media-device failures instead of silently hiding them. Browser microphone permission and an unmuted microphone are still required.
