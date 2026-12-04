# Security audit ? 4 December 2026

Scope: current frontend/backend source, dependency lockfiles, repository history, authentication, authorization, query/body validation, checkout, file uploads, browser rendering and hosting headers. Reference taxonomy: [OWASP Top 10:2025](https://top10.owasp.org/2025/) and [MITRE CWE](https://cwe.mitre.org/). This is a source review and targeted regression audit, not a guarantee against every CWE or a production penetration test.

## Critical action required: historical credentials

The history scan examined 9,091 text blobs and found `backend/.env` in older commits. Apparent credentials include `MONGO_URI`, `JWT_SECRET`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `ADMIN_PASSWORD`. No values are included here or in tool output. Current tracking excludes `.env`, but removing a file does not revoke its historical contents (CWE-798/CWE-200).

Treat historical credentials as compromised unless already revoked:
1. Rotate the MongoDB database user's password and update backend hosting/local configuration; review database access and restrict network permissions where practical.
2. Replace JWT_SECRET with a fresh cryptographically random secret (at least 32 bytes). This revokes existing bearer tokens. Do not commit the new value.
3. Rotate/revoke Cloudinary credentials and update backend hosting configuration.
4. Change the actual admin account password in MongoDB through the authenticated change-password endpoint or a controlled administrative reset. Changing ADMIN_PASSWORD alone does not update an already-seeded account.
5. Redeploy backend after updating secrets. Review relevant provider access logs for misuse.
6. After rotation, coordinate historical file removal with repository collaborators and GitHub support as needed. History rewriting/force-pushing was not performed; old clones and forks may retain secrets.

## Code fixes

| Finding | Mapping | Change |
|---|---|---|
| Predictable public tracking IDs exposed complete orders and customer PII | CWE-639, CWE-200 | Require customer authentication and ownership in the database query; return only tracking display fields. Customer order history also excludes internal notes. |
| Admin middleware did not enforce token purpose | CWE-287, CWE-863 | Require an admin type claim and HS256; enforce a minimum secret length; revoke admin sessions via token version on password changes. |
| Authentication lacked a dedicated attempt limit and consistent type/length checks | CWE-307, CWE-20 | Shared authentication limiter; validate email/password types, minimum 12-character new passwords, maximum 72 UTF-8 bytes for bcrypt. |
| Request objects could reach MongoDB selectors; pagination was unbounded | CWE-943, CWE-400 | Reject operator/prototype keys, nested/duplicate query values, excessive pagination, oversized/deep request bodies and invalid numbers. |
| Product request bodies were assigned wholesale | CWE-915 | Explicit writable-field allowlist; protected identifiers, timestamps, ratings and derived prices are not assignable. |
| ONLINE payment value bypassed the COD fee without a payment integration | CWE-840 | Checkout only accepts COD and calculates its fee on the server. |
| Repeated cart lines bypassed per-product limits; partial stock changes could survive failures | CWE-841, CWE-362 | Aggregate product quantities; transactionally read products, deduct stock and create the order. |
| Untrusted customization and shipping data were insufficiently validated | CWE-20, CWE-400 | Bound address/cart fields and require valid configured personalization values. |
| Upload endpoint accepted arbitrary file contents | CWE-434 | Bound multipart counts and size; accept JPEG/PNG/WebP signatures only; Cloudinary decodes/re-encodes images to WebP with bounded dimensions. |
| Error responses could disclose database/internal details | CWE-209 | Generic library/database errors, explicit safe validation messages, generic parser errors, no request URLs in access logs. |
| Host configuration lacked several frontend defenses | CWE-16 | Deny framing/objects, constrain base URL, nosniff/referrer/permissions headers; API no-store; remove wildcard CORS fallback. |
| Known vulnerable direct/transitive dependencies | CWE-1104 | Update dependency locks; upgrade Multer, React Router and Vite; replace nodemon with Node watch mode. |

## Validation

- Backend: 12 passing tests, including HTTP unauthorized access, malformed/oversized input, login throttling, token-type/version/algorithm checks, tracking ownership, field allowlists, pricing/quantity bypass attempts and transaction wiring/failure rollback simulation.
- Production frontend build passes after React Router 7 and Vite 7 upgrades.
- Browser smoke checks: 19 routes at 320/375/768/1440px using synthetic API data; no JavaScript errors or page-level overflow; menu and 404 checks pass.
- `npm audit` reports zero known vulnerabilities for frontend, backend and the existing root package at review time. This is advisory-database coverage, not proof of exploitability or absence of undisclosed flaws.
- Current tracked secret guard passes. Historical credential exposure remains actionable.

## Deployment requirements and remaining limits

- Rotate exposed secrets before relying on any code-level security fix. Repository changes alone do not revoke credentials.
- Use Node >=22.12 for both deployments (Node 22 CI). New checkout transactions require a MongoDB replica set or sharded deployment, such as Atlas; standalone MongoDB will not support checkout. A read-only hello check confirmed that the locally configured MongoDB connection is a replica set and supports transactions. No live database mutation or production load/exploit testing was performed. Transaction tests use controlled mocks rather than a live replica set.
- Deploy frontend and backend together: tracking now requires customer login; existing admin tokens without the type claim are invalidated and require sign-in again.
- Rate limits use per-process memory. Multi-instance/serverless deployments need a shared rate-limit store or provider/WAF limits for a reliable global limit. Configure TRUST_PROXY_HOPS only for a verified, fixed proxy topology; do not blindly trust forwarded headers.
- Bearer tokens remain in localStorage to preserve the current cross-origin architecture. A future session design using HttpOnly cookies needs deliberate cross-origin/CSRF handling. The CSP is a baseline, not a full script allowlist.
- Checkout has no idempotency key: repeated valid submissions may create separate orders. Password recovery, email verification, MFA, centralized security monitoring, hosting account permissions and provider credential revocation need separate operational validation.
- The CI workflow audits dependencies, builds, runs regression tests and checks tracked files for high-confidence secret patterns. Enable GitHub secret scanning/push protection as well; custom patterns do not cover all secrets or Git history.

Deployment follow-up: package engines pin Node 22.x; Netlify already selects Node 22. Provider credential rotation and deployed environment settings still require authenticated provider access.
