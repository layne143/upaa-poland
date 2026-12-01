# upaa-poland
UPAA Poland - a welcoming home for University of the Philippines alumni in Poland.

A responsive GitHub Pages website with Supabase authentication, administrator-reviewed membership, a consent-based private directory, and private profile photos.

## Trial mode

The site defaults to trial mode, including the GitHub Pages build. Visitors can select **Log in** without credentials and explore a read-only demo profile and two fictional directory members. No account is created and trial mode does not connect to Supabase. The trial session lasts until logout or the browser tab closes.

To switch to real membership, set `VITE_DEMO_MODE=false` for local development and in the GitHub Pages workflow, then complete the Supabase and privacy setup below before redeploying. Trial mode is not authentication and must not be used to protect real member data.

## Deployment status

The trial website can be deployed before Supabase is configured. With trial mode disabled and no publishable key, account submissions are disabled and the directory remains locked.

Live accounts require the database setup below and a publishable key. Never put a Supabase secret, `service_role` key, database password, or personal member information in this repository or a `VITE_` variable. All `VITE_` variables are included in the public frontend bundle.

## Supabase setup

Target project: `ktrywlfeqerkmvnuhsxt`.

1. Review the project before applying changes. In its SQL editor, run [supabase/schema.sql](supabase/schema.sql) **once**, as the project owner. The transaction creates only `upaa_`-prefixed tables/functions/policies and the private `upaa-member-photos` bucket. It does not change existing auth triggers or automatically import other application users. If a name already exists, stop and inspect it rather than replacing it.
2. Enable email/password authentication and require email confirmation. Set the Site URL to `https://layne143.github.io/upaa-poland/`. Add these allowed redirect URLs:
   - `https://layne143.github.io/upaa-poland/`
   - `https://layne143.github.io/upaa-poland/#account`
   - `https://layne143.github.io/upaa-poland/#password`
   - For local development only: `http://127.0.0.1:5173/upaa-poland/**`
3. Configure production SMTP, appropriate authentication rate limits, and password security in Supabase. Email verification and password-reset links use PKCE; open the email link in the same browser that requested it.
4. Finalize the privacy notice in [src/main.js](src/main.js): identify the actual data controller and monitored contact address, lawful bases, retention periods, project region, any international transfers, and processor arrangements. Obtain legal review where appropriate. The supplied notice deliberately identifies these outstanding launch requirements and does not claim GDPR compliance.
5. In GitHub repository **Settings > Secrets and variables > Actions > Variables**, create `VITE_SUPABASE_PUBLISHABLE_KEY` with the project's **publishable** key (or legacy **anon** key). Set it only after the backend and privacy requirements are ready. The project URL is already configured in the deployment workflow.
6. In **Settings > Pages**, choose **GitHub Actions**. Run the **Deploy UPAA Poland to GitHub Pages** workflow, or push a change to `main`.
7. Create and verify your own account, log in, and submit your profile. In the Supabase SQL editor, explicitly assign yourself as an administrator using your real auth user ID:

   ```sql
   insert into public.upaa_admins (user_id)
   values ('YOUR-AUTH-USER-UUID');
   ```

   Find the ID in **Authentication > Users**. The first admin assignment cannot be done from the browser. Refresh My account, open **Manage members**, and approve your membership. Never assign roles from user-editable metadata. To remove an administrator, delete only their `upaa_admins` row.
8. Test with two separate accounts: an unapproved account must not read the directory, an approved account must see only opted-in members, and phone sharing must remain off until separately enabled. Confirm private photo storage and successful verification/reset emails.

If GitHub Actions cannot deploy because this account's Pages site uses a custom domain or organization policy, use the actual deployed URL in the Supabase redirect configuration instead.

## Membership and security model

- Creating a login does not grant directory access. After email verification, a profile starts as `draft`; completing the application makes it `pending`. Only an explicitly assigned administrator can approve or decline.
- Database permissions and row-level security protect records even if a caller bypasses the website. Authenticated users cannot directly insert/update/delete profile or administrator rows. Application and review RPCs validate changes server-side.
- Owners can read their own profile; administrators can review profiles. Approved members still cannot read other raw profile records. The directory RPC returns only consented fields and never returns email.
- Directory consent and contact-number consent are separate and optional. A member can remain approved without being listed.
- Photos are optional, limited to 2 MB and JPEG/PNG/WebP, and kept in a private bucket. The frontend checks file signatures; the bucket enforces declared MIME type and size. Photo access follows approval/consent, and signed URLs expire after 60 seconds. Restrictive storage policies protect the UPAA bucket even if another application has permissive storage policies.
- Approved profile edits retain approval; declined applicants can update and resubmit for another review. Revoking approval blocks future directory requests. Previously viewed data cannot be remotely erased, and already-issued photo URLs can remain valid until their 60-second expiry.
- Members check their application status by logging in. This version does not send approval/decline emails or provide passwordless sign-in.
- No analytics, external font requests, public membership lists, or demo personal data are included.

## Administration and data lifecycle

Before production, establish a documented process for verifying alumni status, reviewing requests, handling exports/deletions, rotating administrators, and removing expired applications and unused uploads.

For a verified deletion request, use the Supabase Storage API/dashboard to remove **only that member's folder** from `upaa-member-photos` first (storage objects must be deleted through Storage, not direct SQL), then remove their `upaa_profiles` row and, if appropriate, `upaa_admins` row through the SQL editor. Deleting their auth user cascades UPAA database rows, but **do not delete a shared-project auth user without checking other applications**. An auth user retained without a UPAA profile can start a new draft by logging in again. There is no self-service account deletion or automatic retention job in this version.

Directory and administration screens paginate 24 members at a time. Review notes are visible to the applicant; do not include confidential third-party information in them.

## Local development and checks

Use Node.js 22. Run `npm run dev` for the trial. To test real accounts, copy [.env.example](.env.example) to `.env`, set `VITE_DEMO_MODE=false`, and add a publishable key for a configured project.

```text
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Tests execute the actual SQL migration against an embedded PostgreSQL engine with mocked Supabase auth/storage infrastructure, including RLS and real role switching. They cover unapproved access, self-approval prevention, administrator escalation prevention, consent, phone privacy, private photos, revocation, and resubmission. This does not substitute for testing the hosted Supabase Auth email and Storage services.

Browser smoke tests explicitly disable trial mode and use no Supabase key to verify the desktop/mobile landing page, navigation, registration-unavailable state, privacy page, and locked directory. Separate trial-mode tests verify immediate entry, fictional members, logout, and isolation from Supabase.

A separate test server uses a deliberately fake publishable key and intercepted network requests to verify profile submission, approval-gated navigation, administrator review, and logout. These UI tests never send credentials or test membership data to the real project. Browser-test servers set their own keys regardless of the development environment.

The Pages build uses a `/upaa-poland/` base path. Update [vite.config.js](vite.config.js) and authentication redirects if the repository path changes.
