# MediaLoad authentication

Next.js brokers account requests to https://storage.lootops.me. The browser uses the same-origin /api/auth routes. Login, registration and forgot-password use POST. The profile uses GET and PUT on /auth/me. Logout clears browser cookies locally. No remote logout, refresh, reset completion, email verification, or second-factor API was supplied.

## Deployment

- Serve the production build over HTTPS. Set APP_ORIGIN to the exact public origin without a trailing slash when a reverse proxy changes the host or protocol.
- Set LOOTOPS_ADMIN_UIDS to the comma-separated LootOps UIDs of the initial trusted MediaLoad administrators. Obtain them from the verified profile page. No configured UID means no initial administrator. Old email-only grants are inactive. Super admins can grant local full or limited permissions to a matching LootOps UID and email. LootOps roles, plans, and metadata never grant local permissions.
- Set LOOTOPS_ADMIN_API_KEY only on the server for GET /admin/users?limit=50. Use a different LOOTOPS_API_KEY for the existing external upload feature. Rotate any previously exposed upload credential. Do not put these values in Git or in public environment variables.
- Migrate legacy accounts through the provider. Existing private spaces and invitations match the email returned by LootOps. Confirm that LootOps verifies email ownership before enabling access to legacy private data. Old local OTP settings are inactive. Configure any required second factor at the provider. Existing local database files were not erased.
- Configure password recovery delivery and the reset destination in LootOps. This app only requests the email.

## Session behavior

The server places the JWT in a host-only HttpOnly SameSite=Lax session cookie with Secure and the __Host- prefix in production. Production needs HTTPS. The server forwards a bearer credential only to the fixed LootOps profile URL, rejects redirects and rechecks that profile for protected access. The cookie cannot be read by browser JavaScript. It still travels with same-origin requests, so the application checks mutation origins. Logout cannot revoke a token already copied elsewhere. The provider controls token expiration. Sign in again when the token expires.

## Contract and tests

Registration uses a returned token if present and otherwise tries the documented login. A profile may be returned directly or under profile. An email is required. A UID is required for administrator access. The directory adapter supports an array or a users array and rejects other envelopes. The exact registration, directory and error response formats require live provider confirmation.

Run npm run build, npm test and npx tsc --noEmit. The integration suite starts its own loopback production server with an isolated mock transport. It never requires real passwords or API keys. Only use the fixture with the test runner. Before deployment, confirm account creation, email delivery, profile field formats, token expiration and directory access with a designated LootOps test account.

