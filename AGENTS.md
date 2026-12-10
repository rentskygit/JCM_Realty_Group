<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Use one root AuthProvider for verified user state, profile reads, and session notifications; this avoids competing auth listeners.
- Protected account pages live under a client-only pathless authenticated layout using getUser in beforeLoad; browser sessions cannot be read during SSR.
- Keep TanStack Router for all navigation; the template does not support a second routing framework.
- user_roles holds only the platform kind of account (super_admin, client, or a mirror/"staff" marker for company staff); staff roles and permissions come from company_members, company_roles and company_role_modules, so one company's roles never affect another.
- Role catalogs and role-permission rows are readable only for the caller's assigned roles or verified Roles/Users module access; this prevents unrelated catalog enumeration without breaking delegated management.
- The root AuthProvider loads verified roles and module permissions; SiteLayout uses one shared AdminLayout for administrators or page-bearing module access and suppresses public headers, while property/category operations retain the administrator-only middleware.
- Keep the administrator sidebar in the shared sticky flex layout on desktop and a hamburger drawer on mobile; this reserves content width without covering pages, and the Administration label appears only on admin URLs.
- Property deletion removes the database row before media cleanup, reports cleanup failures, and preserves shared or external files to avoid deleting other listings' photos.
- Public apartment details use a server-function projection and Query loader; internal notes use column restrictions and a separate server-verified administrator fetch to prevent public disclosure.
- Apartment listing content lives in an index leaf beneath an Outlet-only layout so detail routes mount without pathname checks.
- New and edit property routes share a form and Zod schema; server validation and a service-role-only transactional RPC save the property and relation sets together to prevent partial updates, after the shared administrator middleware verifies the caller.
- Role-check RPCs reveal only the caller's own roles (or trusted service-role checks); public listing metadata follows active-listing visibility, while media enumeration is administrator-only so public photo links still work without exposing the file inventory.
- Upload property photos through the Storage API and finalize verified image bytes via an administrator-only idempotent transaction; enforce count under a property-row lock, and remove old storage files only after database changes commit and shared references are checked.
- Category pages use an Outlet parent with list/new/edit leaves and a shared validated form; all reads and writes use the administrator middleware and caller-scoped client, with property counts joined and foreign-key deletion failures preserved.
- Keep the controlled IconPicker reusable with its Bootstrap icon catalog in a browser-safe module; the root head loads the shared CDN stylesheet once, and unsupported catalog aliases map to existing glyphs without changing saved values.
- Role/user mutations use a service-role-only transactional RPC after caller-scoped module authorization; a shared transaction lock serializes privilege changes and protects administrator invariants, and Auth API failures remain explicit and retryable.
- Qualifications use the shared declarative schema for wizard, details and server validation; caller-scoped reads/writes protect ownership, while module-verified staff reassignment uses an atomic service-only RPC to avoid partial overwrites.
- Share AccountMenu across public and administrator headers; personal profile writes use caller-scoped server validation while Supabase Auth owns metadata, passwords and confirmed email changes.
- Clients list/status filtering and assignment use service-only SQL functions after caller-scoped module verification; pagination happens in SQL and assignment validates roles and references atomically.
- Showings share date/time validation and dialogs; personal actions use caller-scoped RLS, while module-authorized staff mutations use a service-only transactional RPC that checks assignment and all-access deletion without weakening existing policies.
- Clients and Showings reuse server-only agent/property option readers behind their own module middleware so shared dropdown data never expands either module's access.
- Multi-company: every staff server function resolves its company with companyScope (src/lib/company-scope.server.ts) and filters service-role queries by it explicitly; RLS repeats the same rule, because service-role reads bypass RLS.
- The company of a request never comes from the browser for staff (always their membership); only Super Admin's selector value (x-company-id header, null = all companies) is honoured, and new records for Super Admin in "All companies" need an explicit company.
- Client status, notes, assigned adviser and property of interest are per company (client_pipeline, client_notes, company_clients); profiles.assigned_adviser_id / property_of_interest_id are legacy mirrors and must not be read.
- A company sees only clients linked in company_clients; links are created by showings, interest, staff actions and companies flagged receives_new_clients, never by listing all client accounts.
- Super Admin is assigned only in the database; SQL and server code reject assigning or removing it, and platform-only modules (modules.platform_only) are never grantable to company roles.
- Writes Super Admin makes inside a company, and sensitive changes by anyone (roles, users, client approvals, rentals), are recorded in audit_log (auditPlatform in TypeScript, audit_write in SQL).
- Property photos are stored as company/property/file; the server re-checks the path against the property's company before finalizing.
- Database changes go through migrations only; docs/sql holds earlier hand-run scripts and is historical. Cross-company assertions live in src/test/company-isolation.sql and always roll back.
