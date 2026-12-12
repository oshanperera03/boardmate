# Boardmate

Boardmate is a role-based boarding discovery and booking platform for students and boarding owners. It provides account registration and verification, property and room management, booking workflows, notifications, featured listings, and administrator approval tools.

## Features

- Student registration, email verification, profile management, and boarding search
- Student room and property discovery with booking requests
- Boarding owner registration and approval workflow
- Owner property, room, availability, and booking management
- Featured listing requests and administrator review
- PayHere sandbox/live checkout for featured-property promotions, alongside bank transfer
- Role-restricted student, owner, and administrator dashboards
- Supabase Authentication, Postgres, Realtime, and Storage

## Technology

- React 19, TypeScript, Vite, React Router, and Tailwind CSS
- Supabase Auth for email/password and Google sign-in
- Supabase Postgres with row-level security and transactional database functions
- Supabase Realtime for notifications
- Supabase Storage for property images

## Supabase setup

1. Create a Supabase project.
2. In the project SQL Editor, run [`supabase/migrations/20261201010000_boardmate_supabase.sql`](./supabase/migrations/20261201010000_boardmate_supabase.sql). This creates the application tables, row-level policies, booking/admin functions, and the public `property-images` storage bucket.
3. In **Project Settings → API**, copy the Project URL and publishable key into `.env.local`:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

   `.env.local` is ignored by Git. Never put a secret/service-role key in a `VITE_` variable or browser code.
4. In **Authentication → Providers**, enable email/password and configure Google if Google sign-in is required. Add the local and production app URLs to the Supabase redirect URL allow list.
5. In **Authentication → URL Configuration**, set the site URL and redirect allow list for your app.

The app checks that the Supabase PostgREST API can read the application schema when it starts. A startup warning means the URL/key is wrong or the SQL migration has not been applied.

### PayHere featured-property payments

The existing bank-transfer and screenshot-review option remains available. Owners can also pay the LKR 200 promotion fee through PayHere; a verified PayHere payment creates the same administrator-review request. The browser never receives the PayHere Merchant Secret, and returning from PayHere alone does not count as payment confirmation.

1. Apply the latest Supabase database migration, then deploy both Edge Functions:

   ```sh
   npx supabase db push
   npx supabase functions deploy payhere-checkout
   npx supabase functions deploy payhere-notify
   ```

2. In the Supabase Dashboard, set these **Edge Function secrets** (do not add them to `.env.local`, frontend variables, or source control):

   - `PAYHERE_MERCHANT_ID` — your sandbox merchant ID while testing
   - `PAYHERE_MERCHANT_SECRET` — the secret generated for your website domain in PayHere
   - `PAYHERE_MODE` — `sandbox` for testing; use `live` only when ready for real payments
   - `BOARDMATE_APP_URL` — the public HTTPS origin of the deployed app, without a path

   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are provided to deployed Supabase Edge Functions by Supabase.

3. In the PayHere sandbox merchant portal, register/approve the same domain used for `BOARDMATE_APP_URL` and use the Merchant Secret issued for that domain. PayHere needs a publicly reachable notification endpoint; local `localhost` URLs will not receive payment notifications.
4. Open **Owner → Promote a property**, select PayHere, and complete a sandbox transaction. The verified server notification updates the payment record; the promotion then appears in the existing admin approval queue. Test failed/cancelled payments too. Do not treat PayHere’s browser return page as proof of payment.

The PayHere payment notification is signature-checked against the Merchant Secret and matched against the stored order amount/currency before any payment or promotion status is changed.

### Provision the first administrator

1. Register an account through Boardmate and confirm its email.
2. In the Supabase SQL Editor, promote that profile using the account email:

   ```sql
   update public.profiles
   set role = 'admin',
       approval_status = 'not_required',
       account_status = 'active',
       updated_at = now()
   where id = (
     select id from auth.users
     where email = lower('admin@example.com')
   );
   ```

3. Sign in through `/admin/login`.

Administrator roles cannot be assigned from the browser. Review and suspension actions run through database functions which verify the caller's administrator profile.

## Existing Firebase project

Boardmate no longer connects to Firebase, and this setup does not copy the old Firebase testing data or Firebase Auth accounts. Create new Supabase accounts; Google sign-in users should register again through the Supabase-backed app.

## Local development

Requirements: Node.js 22 or newer and npm.

```sh
npm install
npm run dev
```

Vite normally serves the application at `http://localhost:5173`.

## Available scripts

```sh
npm run dev
npm run build
npm run lint
npm run preview
```

## Main application routes

| Route | Purpose |
| --- | --- |
| `/` | Public landing page |
| `/register` | Student registration |
| `/owner/register` | Boarding owner registration |
| `/login` | Student or owner login |
| `/admin/login` | Administrator login |
| `/student/search` | Search available properties |
| `/student/bookings` | Manage student bookings |
| `/owner/properties` | Manage owner properties |
| `/owner/rooms` | Manage owner rooms |
| `/owner/bookings` | Manage owner booking requests |
| `/admin/requests` | Review owner requests |
| `/admin/properties` | Review property requests |
| `/admin/featured-listings` | Review featured listing requests |

## Production checklist

- Configure production Auth redirect URLs and email confirmation templates.
- Enable and test the Google provider if it is offered to users.
- Review the SQL migration, row-level security policies, and Storage policies before deployment.
- Provision administrator roles only through trusted Supabase SQL access.
- Use separate Supabase projects for development and production.
