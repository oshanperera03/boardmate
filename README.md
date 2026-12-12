# Boardmate

Boardmate is a role-based boarding discovery and booking platform for students and boarding owners. It provides account registration and verification, property and room management, booking workflows, notifications, featured listings, and administrator approval tools.

## Features

- Student registration, email verification, profile management, and boarding search
- Student room and property discovery with booking requests
- Boarding owner registration and approval workflow
- Owner property, room, availability, and booking management
- Featured listing requests and administrator review
- ePay sandbox/live checkout for featured-property promotions, alongside bank transfer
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

### ePay featured-property payments

The existing bank-transfer and screenshot-review option remains available. Owners can also pay the LKR 200 promotion fee through ePay hosted checkout; a verified ePay payment creates the same administrator-review request. Card details are entered on ePay and are never handled by Boardmate. Returning from checkout alone does not count as payment confirmation.

1. Apply the latest Supabase database migrations, then deploy all three Edge Functions:

   ```sh
   npx supabase db push
   npx supabase functions deploy epay-checkout
   npx supabase functions deploy epay-payment-status
   npx supabase functions deploy epay-webhook
   ```

   If deploying in the Supabase Dashboard instead of using the CLI, apply `20261212103500_epay_featured_property_payments.sql` in the SQL Editor if the earlier featured-payment migration is already applied. On a fresh database, apply the migrations in timestamp order. Do not rerun migrations that have already been applied. Deploy `epay-checkout`, `epay-payment-status`, and `epay-webhook` from **Edge Functions** using the matching `index.ts` files in `supabase/functions/`; set `epay-webhook` to **not require JWT verification** because it is called by ePay, not by a signed-in browser. Remove the old deployed `payhere-checkout` and `payhere-notify` functions and delete their PayHere Edge Function secrets after the ePay functions are deployed.

2. In the ePay sandbox dashboard, create an API secret key with both `payments:write` and `payments:read` scopes. The read scope lets Boardmate verify a completed checkout from ePay if a webhook is delayed. In the Supabase Dashboard, set these **Edge Function secrets** (never add them to `.env.local`, frontend variables, or source control):

   - `EPAY_SECRET_KEY` — your ePay sandbox key (`sk_test_...`). The key prefix selects the matching ePay API environment.
   - `BOARDMATE_APP_URL` — the public HTTPS app origin, such as `https://boardmate-sooty.vercel.app`, with no path.

   Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions. Do not expose the ePay secret key or Supabase service-role key in the browser.

3. In ePay **Developers → Webhooks**, add this HTTPS endpoint, replacing the project reference with your Supabase project reference:

   ```text
   https://<project-ref>.supabase.co/functions/v1/epay-webhook
   ```

   Subscribe to `payment.succeeded`, `payment.failed`, `payment.canceled`, and `payment.expired`. Copy the endpoint signing secret (`whsec_...`) into the Supabase `EPAY_WEBHOOK_SECRET` secret. The ePay webhook points to Supabase, so it does not require a custom website domain or the Vercel domain to be registered with ePay.

4. Open **Owner → Promote a property**, select ePay, and complete a sandbox transaction. The signed webhook confirms the payment and moves the promotion into the existing admin approval queue. When returning from checkout or resuming a pending checkout, Boardmate also verifies the payment status server-to-server with ePay. Declined attempts can be retried on ePay checkout; canceled and expired payments are not treated as paid. Do not treat browser return parameters as proof of payment.

The ePay REST API creates hosted checkouts with amounts in minor units (LKR 200 is `20000`). The webhook validates its HMAC signature, environment, order, amount, and currency before updating payment status. The previous PayHere migration is retained for migration history and existing records; the current checkout uses ePay.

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
