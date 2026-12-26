# Stage 61A — Call reconnection and network status

This update is based on the user-tested Stage 60 project. It preserves the existing call history, fullscreen controls, ringtone, call navigation, and LiveKit audio/video interface.

## Included

- Adds a live connection status inside the LiveKit call screen.
- Shows `Reconnecting automatically…` when LiveKit enters a reconnecting state.
- Shows the weakest reported participant network quality: Excellent, Good, Poor, or Lost.
- Uses LiveKit's built-in reconnect behavior; it does not create a second room or manually restart a call.
- Adds no database migration and requires no new Supabase or LiveKit secrets.

## Install and test

1. Back up the working Stage 60 project.
2. Extract this ZIP into the project root, replacing the files.
3. Run `npm install` if dependencies are not installed, then `npm run build`.
4. Test a normal call between two accounts.
5. During a test call, briefly disable and restore network connectivity. The status should show reconnecting while LiveKit recovers, then return to Connected.
6. Observe the network quality label while using Wi-Fi with different signal strengths. Quality is reported by LiveKit and may initially show Checking network.

## Scope note

This is Stage 61A only. Persistent calls while navigating between pages, picture-in-picture, and push notifications while the app is closed/backgrounded are separate Stage 61B work. Browser push requires notification permission and server-side push configuration.
