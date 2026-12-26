# KithaLovers Stage 65 — Platform Monitoring & System Health

## Included
- Administrator-only `/admin/monitoring` workspace, linked from the desktop Admin menu and command-center shortcuts.
- Privacy-preserving frontend telemetry for generic JavaScript runtime errors, unhandled promise rejections, React render errors and slow initial page loads.
- Event throttling per browser session and server-side per-member event rate limiting.
- Database monitoring endpoint status plus observed call-session and email-notification failure indicators.
- Incident creation, severity classification, service categorization, investigation, resolution and reopening.
- Append-only audit events for incident creation and updates, integrated with the existing `admin_audit_logs` vocabulary.
- Responsive layout consistent with KithaLovers purple/lilac administration design.

## Database migration
Run `supabase/stage65_platform_monitoring.sql` in Supabase SQL Editor after Stage 64 and all earlier migrations. It creates `platform_monitor_events` and `platform_incidents`, plus administrator-only RPCs:
- `record_platform_monitor_event(...)`
- `admin_platform_monitoring_overview()`
- `admin_update_platform_incident(...)`

The migration requires the existing Stage 10 `admin_audit_logs`, Stage 17 `email_notification_log`, and Stage 55 `call_sessions` tables. These tables are already used by prior Stage 62/63 migrations.

## Privacy and monitoring boundaries
- Telemetry persists only allowlisted event codes and route paths. It does not store exception messages, stack traces, query strings, message content, attachments, call recordings, room names, payment references or verification evidence.
- Telemetry is recorded only for authenticated members, is rate-limited server-side, and is readable only through an administrator-authorized aggregate RPC.
- The database indicator confirms that the monitoring RPC/database path responded successfully.
- LiveKit and email provider availability are not directly probed. The dashboard shows observed call and email failure records and explicitly labels these as activity indicators, not live provider health checks.

## Build and deploy
```bash
npm install
npm run build
vercel deploy --prod
```
Apply the SQL migration before opening `/admin/monitoring`. If the migration is missing, the page displays a clear migration error.
