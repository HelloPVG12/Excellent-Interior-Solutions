# Excellent Interior Solutions Quotation Management System

A production-ready quotation management SaaS for an interior solutions company, built with React, TypeScript, TailwindCSS, ShadCN-style UI components, Supabase Auth, Supabase PostgreSQL, and Vercel deployment.

## Features

- Supabase authentication with Admin and Staff roles
- Dashboard metrics for quotations, customers, monthly revenue, monthly quotations, recent quotations, and top services
- Customer management with add, edit, delete, search, filter, and quotation history
- Admin price master with add, edit, delete, duplicate, enable, and disable controls
- Company settings with bank details, logo upload, and signature upload
- PDF design settings with colors, typography, logo sizing, logo position, and column visibility controls
- Quotation builder with unlimited measurement rows, duplicate row, delete row, drag reorder, auto SQFT and amount calculations
- Totals for total SQFT, subtotal, packing, transport, installation, additional charges, discount, GST, grand total, Indian currency formatting, and amount in words
- Three PDF templates: Detailed Measurement, Customer Version, and Price Only
- Professional A4 PDF export with header, customer box, item table, totals, amount in words, bank details, terms, signature, and footer
- Quotation history with search, filter, view/export, duplicate, WhatsApp sharing, and Admin delete controls
- Soft delete and Admin recycle bin with restore and permanent delete
- Excel export for quotations
- Mobile responsive layout

## Project Structure

```text
.
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.ts
├── tsconfig.json
├── tsconfig.node.json
├── vercel.json
├── supabase/
│   └── schema.sql
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── types.ts
    ├── vite-env.d.ts
    ├── components/
    │   └── ui.tsx
    └── lib/
        ├── calculations.ts
        ├── excel.ts
        ├── pdf.ts
        ├── supabase.ts
        └── utils.ts
```

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Create `.env.local`:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

3. Start the development server:

```bash
npm run dev
```

4. Build for production:

```bash
npm run build
```

If environment variables are missing, the app runs in local demo mode so the interface can still be reviewed.

## Supabase Setup

1. Create a Supabase project.
2. Open SQL Editor.
3. Run the full contents of `supabase/schema.sql`.
4. Go to Authentication > Providers and enable Email.
5. Create your first user in Authentication.
6. If needed, promote the user to Admin:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@your-company.com';
```

7. Copy the Project URL and anon public key into `.env.local` and Vercel environment variables.

## Roles

- Admin: full access to dashboard, customers, price master, quotations, settings, recycle bin, delete and restore tools
- Staff: create quotations and view quotation history, with destructive controls hidden

## Vercel Deployment

1. Push the project to a Git repository.
2. Import the repository in Vercel.
3. Set framework preset to Vite.
4. Add environment variables:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

5. Deploy.

Vercel will use:

```bash
npm run build
```

and serve the `dist` folder.

## Notes

- PDF generation uses `jsPDF` and `jspdf-autotable` with A4 layout, table pagination, Indian currency formatting, and UTF-8 text handling.
- Logo and signature uploads are stored as data URLs in company settings for portability. The schema also creates a `brand-assets` bucket for teams that later want storage-backed signed uploads.
- Deleted quotations remain in the recycle bin and the schema includes `purge_expired_deleted_quotations()` for scheduled cleanup after 7 days.
