# KithaLovers Stage 63 — Advanced Reports & Analytics

## What's included
- New administrator-only `/admin/reports` workspace.
- Preset periods: last 7, 30, 90, and 365 days; custom date ranges are supported up to 366 inclusive days.
- Live aggregate reporting for registrations, matches, messages, calls, membership revenue, payment statuses, subscriptions, moderation reports, and registration country distribution.
- Daily trend table and CSV export covering summary, daily metrics, and country distribution.
- Responsive layout consistent with the existing purple/lilac admin design.

## Database migration
Run `supabase/stage63_advanced_reports.sql` in Supabase SQL Editor after Stage 62 has been applied.

The migration creates `public.admin_advanced_reports(date,date)`. It is `SECURITY DEFINER`, validates the JWT `app_metadata.role = admin`, restricts execution to authenticated users, and returns aggregate-only data. It does not return member identifiers, message bodies, call room names, or payment references.

## Frontend
The new route is `/admin/reports`, linked from the desktop Admin menu. Existing Stage 62 dashboard and data model remain intact.

## Build and deploy
```bash
npm install
npm run build
vercel deploy --prod
```

Apply the SQL migration before opening the reports page. If the function is not yet installed, the page displays the Supabase error and migration reminder.
