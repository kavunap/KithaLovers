# KithaLovers Stage 66C — Navigation Deduplication

## Change
Removed the duplicate `/connections` destination from the **My connections** dropdown.

- **Chats** remains the single primary navigation entry for `/connections`.
- **My connections** now contains only Saved profiles, Profile activity, and Call history.
- Mobile navigation is unchanged; its Chats shortcut remains the single mobile entry to `/connections`.

## Scope and safety
Only the desktop navigation link was removed. No route definitions, role checks, database schema, Supabase policies, or messaging functionality were changed.

## Verification
The changed TSX file was checked for syntactic validity. Run `npm install` and `npm run build` locally before deployment.
