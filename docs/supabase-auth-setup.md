# Supabase Auth and workspace setup

This migration establishes organization membership and signed workspace-role claims. The application data layer is still SQLite; this is an authentication foundation, not the PostgreSQL persistence migration.

## Configure a Supabase project

1. Apply `backend/database/migrations/20261124_supabase_workspaces.sql` in the Supabase SQL Editor. It is safe to run again: it creates a personal workspace for existing non-invited users who do not yet have a membership.
2. In **Authentication → Hooks**, enable the **Custom Access Token** hook and select `public.custom_access_token_hook`.
3. Configure the Auth site URL and redirect URLs for the deployed app. Enable email/password sign-in only if it matches the product's onboarding policy.
4. Set the frontend build variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (or the project's publishable key)
5. Set backend variables:
   - `APP_ENV=production`
   - `SUPABASE_AUTH_REQUIRED=true`
   - `SUPABASE_URL`
   - For legacy HS256 projects only, `SUPABASE_JWT_SECRET`; asymmetric signing keys are verified through the project's JWKS endpoint.

Never put a Supabase service-role key or JWT signing secret in frontend variables.

## Guest preview and personal workspaces

Visitors without a session can browse the application shell and empty-state screens. The frontend does not load workspace data for guests; protected API actions open the sign-in dialog, and the backend continues to enforce authentication. Do not treat the guest preview as permission to expose private workspace data.

Self-signup asks only for email and password. The database trigger creates one personal workspace for the new account, and the application selects that membership automatically without showing a workspace switcher. The migration and custom access-token hook above must be installed for this flow to work.

Email confirmation can be disabled for local testing, but should remain enabled for public production signups. Disabling it avoids confirmation emails; it does not bypass the authentication or workspace-membership checks.

## Organization membership

New self-signups receive a workspace and the `owner` role. Membership roles are `owner`, `admin`, `editor`, and `viewer`. The custom access-token hook copies memberships from PostgreSQL into the signed `workspace_memberships` claim. If a signed-in user sees the workspace setup error after installing the migration and hook, run the updated migration again to backfill existing accounts, then sign out and sign in so Supabase issues a token with the new claim. The API verifies the token signature, issuer, audience, expiry, user ID, selected workspace, and role before allowing workspace API access.

An invited user is intentionally not given a workspace automatically. Until an invitation-management endpoint is implemented, an administrator must invite that user through Supabase Auth and add the resulting `auth.users.id` to `public.workspace_members` for the target workspace. Membership updates take effect after the user's access token is refreshed.

Editors and higher can upload documents, confirm quotes, save business context, record decisions, add actual events, and import settlement data. Viewers retain analysis and read access.

## Remaining production work

The current application data and RAG index still use SQLite/FTS5. Do not treat this configuration as a completed Supabase PostgreSQL deployment. PostgreSQL migrations for application data and tenant-isolation tests against PostgreSQL remain required before multi-instance commercial use.

An explicit-path SQLite backup/restore helper is available at `scripts/sqlite_backup.py`; it verifies database integrity and preserves a pre-restore copy when replacing an existing database. Backups are not encrypted or scheduled, so configure protected off-site storage and retention separately. The staging checker at `scripts/staging_smoke_check.py` verifies liveness and authentication boundaries, but still needs to be run against the live staging project before launch.

Invitation management is also not implemented. Until it is, an administrator must add invited users to `public.workspace_members` and have them refresh their access token.
