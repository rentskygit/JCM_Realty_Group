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
- Treat user_roles as the permission source; legacy profile roles are compatibility data, not authorization authority.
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
