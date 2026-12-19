# Night Riders

Monorepo for a LPU late-night campus snack and beverage delivery platform.

## Folder structure

```text
apps/
  customer/   Mobile-first customer quick-commerce PWA
  rider/      Mobile-first rider queue and cash-ledger PWA
  admin/      Desktop-first operations dashboard
packages/
  shared/     Shared TypeScript types and Supabase client helper
supabase/
  migrations/ PostgreSQL schema, RLS, views, RPCs, storage, and seed data
  functions/  Supabase Edge Functions for secure rider administration
```

## Local setup

1. Install Node.js 20+ and the Supabase CLI.
2. Copy each `apps/*/.env.example` file to `.env.local` and add the project URL and anon key.
3. Install dependencies:

   ```powershell
   npm install
   ```

4. Start local Supabase:

   ```powershell
   supabase start
   supabase db reset
   supabase functions serve
   ```

5. Start the three apps in separate terminals:

   ```powershell
   npm run dev:customer
   npm run dev:rider
   npm run dev:admin
   ```

## Supabase deployment

```powershell
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy admin-create-rider
supabase functions deploy admin-update-rider-password
supabase functions deploy admin-toggle-rider-status
```

Configure these Edge Function secrets:

```text
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Enable Google OAuth in Supabase Auth and add the customer app callback URL. The rider app only uses username/password credentials created through `admin-create-rider`; rider username names are mapped to `<username>@riders.campus.local`.

Create the initial admin profile after creating the auth user:

```sql
insert into profiles (id, role, full_name, email, is_active)
values ('AUTH_USER_UUID', 'admin', 'Campus Admin', 'admin@night-riders.local', true);
```

Create the two sample rider accounts by calling `admin-create-rider` from the Admin UI or with an authenticated admin request. Seeded sample usernames:

```text
rider_bh1_a
rider_bh1_b
```

The SQL migrations seed two hostels, blocks and 40 rooms, five categories, fifteen products, and private payment-proof storage. Assign stock through the Admin Inventory panel or `admin_assign_stock`.

## Build verification

```powershell
npm run build
```
