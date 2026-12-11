# Neon Auth Email Provider Setup (Resend SMTP)

Status: **prepared, awaiting SMTP credentials.** Neon Auth currently uses the shared sender `auth@mail.myneon.app` (type `shared`). Auth emails are OTP-based (`email_verification_method: "otp"`, `require_email_verification: true`). Real delivery/OTP verification is the one unverified auth path — see `docs/RELEASE_ACCEPTANCE.md` caveat 1.

## Chosen provider: Resend (SMTP relay)

Resend provides an SMTP interface in addition to its HTTP API:

| Setting | Value |
|---|---|
| Host | `smtp.resend.com` |
| Port | `465` (SSL) or `587` (STARTTLS) |
| Username | `resend` |
| Password | Resend API key (starts `re_…`) |
| Sender email | A verified Resend sender, e.g. `auth@<your-domain>` (or `onboarding@resend.dev` for testing only — limited deliverability) |
| Sender name | e.g. `CareerForge AI` |

Prerequisite in Resend: verify the sending domain (DNS records) or use the test sender. The sender address must be authorized or auth emails will bounce.

## Credential handoff (secure)

Do **not** paste secrets in chat or commit them. Add to `.env` (already gitignored) or `.env.local`:

```dotenv
AUTH_SMTP_HOST=smtp.resend.com
AUTH_SMTP_PORT=465
AUTH_SMTP_USERNAME=resend
AUTH_SMTP_PASSWORD=re_xxxxxxxxxxxxxxxx
AUTH_SMTP_SENDER_EMAIL=auth@yourdomain.com
AUTH_SMTP_SENDER_NAME=CareerForge AI
```

## Configuration contract (verified against Neon MCP)

Tool: `update_auth_email_provider` on project `frosty-star-74114153`, branch `br-wild-violet-axlka2p6` (`production`).

```json
{
  "type": "standard",
  "host": "smtp.resend.com",
  "port": 465,
  "username": "resend",
  "password": "<API key>",
  "sender_email": "auth@yourdomain.com",
  "sender_name": "CareerForge AI"
}
```

Notes:
- `body.type` is a discriminated union: `"standard"` (full SMTP fields, all required in output) or `"shared"` (revert to Neon sender, only `sender_email`/`sender_name`/`type`).
- Scope: branch-level. Changing it affects only the `production` branch's auth emails.
- Reverting is one call with `type: "shared"`.

## Verification procedure

1. `update_auth_email_provider` with the standard body → confirm `get_neon_auth_config` shows `email_provider.type: "standard"`.
2. `send_auth_test_email` to the real test mailbox → expect `success: true`. (Only send to an address the owner provided.)
3. Trigger a real OTP: sign up a fresh test account with the real mailbox (or resend-verification on an unverified account) → confirm the email arrives.
4. Complete `emailOtp.verifyEmail` with the received code through the app's `/api/auth/email-otp/verify-email` endpoint → expect success and `emailVerified: true`.
5. Negative checks already verified and should be re-confirmed after the change: invalid OTP → 400 `INVALID_OTP`; resend rate limiting → 429 after ~8 requests.
6. Optionally test expiry by waiting out the OTP TTL.

## Security notes

- The SMTP password is a Resend API key — store only in `.env`/Neon secret storage, never in the repo or chat logs.
- `update_auth_email_provider` is `destructiveHint: true` (it can break all auth email if misconfigured) — run it only with validated credentials, and keep the `shared` fallback documented above.
- After cutover, delete or rotate the Resend key if it was ever exposed.
