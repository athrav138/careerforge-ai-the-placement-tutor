# Provider Access and Rotation Checklist — Phase 4F

Do not provide credentials in ChatGPT, email, or these reports. The authorized owner should perform checks in provider consoles and record non-secret evidence such as project/resource IDs, variable names, timestamps, status, and test outcome.

## Neon Postgres

- **Access:** project owner/admin or role permitted to view projects, branches, roles, and connection credentials; do not request connection strings in chat.
- **Verify:** confirm project ID, production vs integration branch IDs, database, DB role, credential owner, credential status/rotation controls, and every consumer (local development, CI, Vercel environments, scripts, background processing).
- **Action:** provision a replacement credential for the verified role/branch; securely update consumers; validate read/write privileges only in the intended non-production target first; coordinate production consumer updates; revoke old credential only after all consumers pass.
- **Impact/recovery:** old credential revocation can break app, migrations, and jobs. Keep a tested owner-controlled rollback path and avoid copying values into logs.
- **Evidence:** console status and resource IDs, consumer inventory, successful connection check with value redaction, revocation status and timestamp.

## AWS / S3-compatible storage

- **Access:** IAM security auditor/admin able to inspect access key status, last-used details, attached identity, permissions, and bucket policy; key values are not needed for review.
- **Verify:** account and IAM identity, whether the access key is active, last-used service/region/time, least-privilege permissions, storage endpoint/bucket, and consumers in web runtime, Neon Functions, Vercel, and local scripts.
- **Action:** create restricted replacement access, store in approved secret manager, update all consumers, validate upload/download/delete behavior in a safe test bucket, then deactivate the old key. Prefer short-lived role credentials where supported.
- **Impact/recovery:** premature deactivation can break resume uploads and processing. Maintain a rollback window; revoke old key only after consumer cutover evidence.
- **Evidence:** key status and last-used report, identity/permission review, consumer test results, old-key deactivation confirmation.

## Vercel

- **Access:** project owner/admin able to view environment variable names/scopes and deployment history without revealing values.
- **Verify:** affected project and production/preview/development scopes; whether DB, Auth, AWS/storage variables are configured; deployments/functions consuming each; whether changes require redeploy/restart.
- **Action:** stage replacement values securely in the correct scopes; verify deployment preview or controlled consumer check; deploy only with separate authorization; revoke old provider credential after new deployment is confirmed.
- **Impact/recovery:** current deployments may continue using old values until redeployed; incorrect scope changes can interrupt production. Preserve prior deployment rollback capability.
- **Evidence:** variable names/scopes (no values), deployment IDs/status, health check, old credential revocation record.

## Authentication cookie secret

- **Access:** app owner and deployment admin who can inspect auth configuration and session settings without viewing/revealing the value.
- **Verify:** all runtimes using `NEON_AUTH_COOKIE_SECRET`, whether shared across environments, session TTL/rotation behavior, and rollback ability.
- **Action:** generate a new unique secret through approved secure tooling, set it in each intended environment, roll out only under separate deployment authorization, then verify new sign-in/session behavior.
- **Impact/recovery:** signing-secret rotation is expected to invalidate existing signed sessions/cookies; users may need to sign in again. Preserve a controlled rollback plan and communicate impact.
- **Evidence:** non-secret deployment revision, successful new session check, observed invalidation behavior, and confirmation old configuration is no longer active.

## Test password

- **Access:** owner of the test identity and verified non-production Auth project admin.
- **Verify:** whether the account is synthetic, which account it belongs to, target project/branch, and whether the password is shared/reused. Do not authenticate with it until confirmed.
- **Action:** if synthetic and authorized, reset it through the provider and store a new value in the approved test secret store; remove stale copies only after checking required consumers. If identity is uncertain, leave unused and ask the owner to identify it privately.
- **Impact/recovery:** resetting may lock a shared account or break integration runs. Use two dedicated synthetic accounts and no production users.
- **Evidence:** account ID and environment classification only, reset timestamp, successful auth against verified test branch.

## Current status

No provider console/management tools are available to this session. No credential status was confirmed active/inactive, no rotation/revocation was executed, and no deployment was performed. All provider steps above remain owner actions.
