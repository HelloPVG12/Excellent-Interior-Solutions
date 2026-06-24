# Excellent Interior Solutions Quotation Management System

The complete React + TypeScript + TailwindCSS + Supabase project has been generated in the workspace root.

## Run Locally

```bash
npm install
npm run dev
```

Create `.env.local`:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

## Supabase

Run `supabase/schema.sql` in the Supabase SQL Editor. Then enable Email authentication and promote the first admin user:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@your-company.com';
```

## Vercel

Import the repository, choose the Vite preset, add the same two environment variables, and deploy. The included `vercel.json` uses `npm run build` and serves `dist`.
