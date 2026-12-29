# Private online deployment (personal prototype)

Local mode remains the default. Cloud mode is deliberately single-owner, not a multi-user SaaS.

## Free-tier setup
1. Create a dedicated Supabase Free project, not your existing portfolio project's database. In SQL Editor run cloud-schema.sql. The browser never receives the database secret. The schema denies direct anonymous/authenticated access.
2. In Render, create a Free Node web service from the private FresherDesk GitHub repository. Build command: npm ci --no-audit --no-fund && npm run build. Start command: npm start. Health check path: /healthz. Node 24 LTS.
3. In Render's Environment settings, set FRESHERDESK_MODE=cloud, APP_ORIGIN to the exact HTTPS Render URL (no path), APP_USERNAME to owner (or a chosen username), APP_PASSWORD to a unique randomly generated 24+ character password saved in a password manager, SUPABASE_URL to the dedicated project URL, and SUPABASE_SECRET_KEY to its server-only secret key. Never use your Gmail password or paste a secret into chat, source, screenshots, or GitHub. Render supplies PORT. Deploy only after all values are set. Cloud mode fails closed if configuration or database initialization is absent.
4. Visit the HTTPS URL. A browser sign-in challenge must appear before any personal data is visible. Verify from a private/incognito window that /api/state and /api/backup are blocked when not signed in. Only then use Settings > Restore a private backup to import your own JSON. Download a backup periodically.
5. Check the restored counts and reload the app. Supabase keeps your tracker and CV PDFs across Render restarts; never use Render's ephemeral filesystem for real career data.

Free Render services sleep and block SMTP; Supabase Free projects can pause after inactivity. Do not add billing or upgrade automatically. Online mode keeps manual draft/copy/attachment downloads, the CV builder, tracker, follow-ups and learning planner; direct Gmail SMTP and local Ollama are disabled on the hosted server. Keep using local mode for those optional features until a separately authorized Gmail OAuth API integration is implemented. The hosted single-owner login is HTTP Basic Auth over HTTPS; do not share the URL and password as a pair or expose this service as a public multi-user demo. For a public product, implement individual accounts, user-scoped access, abuse protection, recovery and audited OAuth.

Provider references:
- https://render.com/docs/free
- https://render.com/docs/web-services
- https://supabase.com/pricing
- https://supabase.com/docs/guides/api/api-keys


## Optional email-and-password login with remembered sessions
To replace the HTTP Basic Auth dialog, keep the existing randomly generated 24+ character `APP_PASSWORD` secret unchanged as the server-side cookie signing secret. Set `APP_LOGIN_EMAIL` to your email address and `APP_LOGIN_PASSWORD` to a unique password (a long generated password is recommended); set both together in Render Environment and redeploy. Never commit these values. When neither is configured, the old Basic Auth gate remains enabled. Once both are configured, Basic Auth is no longer accepted and the public HTTPS site shows a normal sign-in form.

The Remember me checkbox keeps the HTTPS-only, HttpOnly session cookie for up to 30 days on the same browser; otherwise the browser session expires within 12 hours. Sign out clears the cookie. Changing the login credentials or original signing secret invalidates old sessions. The server limits login attempts and continues to reject unauthenticated API, CV and backup access. Test from a private window before sharing the link; do not share login credentials or make the personal database public.
