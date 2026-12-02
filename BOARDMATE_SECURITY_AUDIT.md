# BoardMate Security Audit

**Assessment type:** Read-only static source/configuration review  
**Assessment date:** 2026-12-02  
**Production access or testing:** None. No production database changes or live penetration testing were performed.

## 1. Executive Summary

The static review identified **no confirmed exploitable vulnerabilities** in the reviewed application source and configuration. It identified one **conditional authentication configuration risk**: the checked-in Supabase local configuration permitted unconfirmed email accounts and weak passwords. That local configuration has since been hardened; the repository documentation says production Auth settings must be configured separately, so production applicability remains unverified.

This is not a certification that the deployed application is secure. Production Supabase Auth settings, deployment environment variables, and deployed database/storage policies were not accessed or dynamically tested. The worktree also contained an existing modification to `src/pages/public/PublicPages.tsx` and an untracked `vercel.json`; these were not changed during this audit.

## 2. Application Architecture Reviewed

- React + Vite frontend and application authentication/routing.
- Supabase Auth and client-side service operations.
- Supabase migrations, SQL policies, database functions, and Storage policies/configuration present in the repository.
- Vercel deployment configuration present in the repository.
- Package manifest and lockfile, where present.

The review was limited to repository contents. No credentials or environment secret values were read or reproduced.

## 3. Critical Vulnerabilities

None confirmed.

## 4. High-Risk Vulnerabilities

None confirmed.

## 5. Medium-Risk Vulnerabilities

### M-1: Weak/unverified signup settings in checked-in Supabase configuration

- **Severity:** Medium (conditional; production applicability unknown)
- **Affected file:** `supabase/config.jsonc`, lines 212, 215, 261, and 263.
- **Initial evidence:** The local Auth configuration set a six-character minimum password, left password requirements empty, disabled email confirmations, and disabled secure password changes.
- **Attack scenario:** If these settings are deployed to production, an attacker could register using an unverified email identity or use a weak password that is easier to guess or reuse. If a valid session is compromised, disabled secure password-change protections may also reduce friction for changing account credentials.
- **Potential impact:** Impersonation of an unverified email address, increased account takeover likelihood, and greater harm from a compromised session.
- **Recommended solution:** Read-only verify the hosted production Auth settings. If the initial values are applied to production, require email confirmation, set an appropriate minimum and password-strength requirement, and enable secure password changes. Validate intended behavior in staging before deployment.
- **Fixed and verified:** The checked-in local configuration was updated to require email confirmation, an eight-character minimum, mixed-case letters and digits, and secure password changes. These values were re-examined in the file; repository validation is recorded below. Production settings were not accessed and remain unverified.
- **Confidence:** 7/10 that the repository configuration has the stated settings; production exposure is unconfirmed.

## 6. Low-Risk Vulnerabilities

None confirmed.

## 7. Authentication Findings

M-1 is the only authentication concern identified. Source-level review did not identify a confirmed authentication bypass or secret exposure. This review did not test actual session invalidation, refresh-token behavior, password-reset email flows, or production redirect allowlists against a deployed project.

## 8. Authorization and Role-Based Access Findings

No confirmed role-escalation or cross-user authorization vulnerability was identified in the reviewed source and SQL. The reviewed SQL uses server-side RLS and role checks for sensitive workflows; client-side route guards are not the sole authorization boundary. This is a static assessment and does not substitute for testing policies against a staging Supabase project with student, owner, admin, and anonymous identities.

## 9. Supabase RLS Findings

No confirmed missing or overly permissive policy was identified in the reviewed migrations. The review did not query the deployed database catalog, so it cannot establish that all migrations have been applied or that deployed policies match the repository. Confirm production schema, RLS enablement, grants, policies, and function privileges from a read-only database inspection before launch.

## 10. Storage Security Findings

No confirmed Storage policy vulnerability was identified in the repository review. Deployed bucket visibility, policies, MIME/size limits, and object access were not verified against the hosted project. Confirm those settings in staging and production before accepting user uploads.

## 11. Frontend and API Findings

No confirmed exploitable frontend/API issue was identified in the reviewed source. Database authorization remains dependent on the deployed RLS policies and grants. No live request manipulation or dynamic XSS testing was performed.

## 12. Vercel Deployment Findings

No confirmed deployment-configuration vulnerability was identified in the repository review. The deployed Vercel project settings, environment-variable values, response headers, HTTPS behavior, cache behavior, and source-map availability were not inspected. Confirm them in the deployment dashboard and against the deployed site without exposing secret values.

## 13. Business Logic Findings

No confirmed booking, occupancy, review, or admin-workflow vulnerability was identified in the reviewed source and SQL. No concurrent booking tests, role-based staging tests, or database transaction/race-condition tests were run. Validate capacity and state-transition invariants under concurrent requests before launch.

## 14. Dependency Vulnerabilities

No dependency vulnerability is confirmed by this source review. A current advisory-database scan was not performed, so this is not a finding of “no known vulnerable packages.” Run the package manager's audit command against the committed lockfile and review advisories before launch; avoid blind upgrades.

## 15. Recommended Fixes

1. Verify production Auth settings. If M-1 values are in use, apply the recommended settings in staging, test signup/password flows, then configure production.
2. Read-only compare the production schema, RLS policies, grants, Storage bucket settings, and functions against the checked-in migrations.
3. Perform role-isolated staging tests for student, owner, administrator, and anonymous access, including ownership changes and invalid booking/occupancy transitions.
4. Verify Vercel environment-variable scope and response security headers without printing secret values.
5. Run a current dependency advisory scan using the repository's package manager and lockfile.

No SQL migration or production change was made. The repository-local settings for M-1 were hardened, but the deployed project settings were not accessed.

**Validation:** `supabase config validate` passed for `supabase/config.jsonc` (`valid: true`, no errors or warnings). Environment references were not resolved, to avoid reading environment values; the CLI reported seven unknown values. This validates local config syntax/schema, not hosted Auth behavior.

## 16. Final Security Assessment

**Assessment:** No confirmed exploitable vulnerability found in the repository review; one medium-severity conditional Auth configuration risk was mitigated in the checked-in local configuration and still requires production verification. **Public launch readiness cannot be concluded** until deployed Supabase Auth, database, Storage, and Vercel settings are verified and the recommended staging checks are completed.
