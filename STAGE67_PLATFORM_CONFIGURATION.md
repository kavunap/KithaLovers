# KithaLovers Stage 67 — Platform Configuration & Feature Control

## Included
- Central administrator workspace at `/admin/platform-configuration`.
- Seven allowlisted configuration controls: new registrations, maintenance mode, member discovery, private messaging, voice/video calls, paid membership upgrades, and profile verification.
- A reason (8–500 characters) is required before every setting change.
- Database-level administrator validation in security-definer RPCs.
- Configuration and audit tables have no direct client table access; administrators use the RPCs only.
- Every actual setting change records the administrator, setting key, previous value, new value, reason, and timestamp.
- The page is available in the Admin menu under Platform Operations.

## Install
1. Back up your current project.
2. Run `supabase/stage67_platform_configuration.sql` in the Supabase SQL Editor.
3. Replace your project files with the contents of this ZIP.
4. Run `npm install` and `npm run build`.

## Important behavior
Stage 67 establishes the centralized configuration registry and audited administrator controls. Setting values are securely saved in Supabase. The member-facing enforcement of these flags (for example, blocking signup when registrations are disabled or displaying a maintenance page) is deliberately not switched on in this stage; that integration is the next stage. This avoids unexpectedly interrupting existing member workflows before each affected page and server-side action has been updated together.

All settings default to the existing app behavior to preserve current functionality after migration. Existing member data is not modified or deleted. Essential safety functions are not among the disableable controls.
