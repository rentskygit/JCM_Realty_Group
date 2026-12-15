// Guía de la página web para el asistente. Cada sección indica quién puede verla:
// el asistente SOLO recibe las secciones permitidas para el usuario que pregunta, así que no
// puede explicar módulos que el usuario no tiene.

export type ChatViewer = {
  kind: "guest" | "client" | "staff";
  userId: string | null;
  name: string | null;
  superAdmin: boolean;
  /** Dueño de su compañía */
  isOwner: boolean;
  companyId: string | null;
  companyName: string | null;
  /** La compañía es JCM (la operadora) y no una compañía socia */
  companyIsOperator: boolean;
  /** Módulos que tiene habilitados (claves de la tabla modules) */
  modules: string[];
};

type Audience =
  | "everyone"
  | "guest"
  | "client"
  | "staff"
  | "owner"
  | "super_admin"
  | { module: string };

type Section = { title: string; audience: Audience; text: string };

const SECTIONS: Section[] = [
  {
    title: "About JCM Realty Group",
    audience: "everyone",
    text: `JCM Realty Group (also RentSky) is a residential rental agency in Massachusetts (Boston, Chelsea, Lynn, Cambridge, Revere, Somerville, Quincy, Malden, Medford, Everett and nearby). We only rent, we do not sell. The website is available in 22 languages with the language button in the top bar.`,
  },
  {
    title: "Apartments (public)",
    audience: "everyone",
    text: `/apartments lists every active apartment with photos, price, bedrooms (category), city and a map. Filters: city, price, bedrooms, pets and more. Each apartment has its own page /apartments/{slug} with photos, description, requirements (income ratio), pet policy, amenities, utilities, parking, lease terms and the button to schedule a showing. Rented or hidden apartments do not appear.`,
  },
  {
    title: "Partners (property owners and companies)",
    audience: "everyone",
    text: `/partners is for property owners and real estate companies that want JCM to publish and rent their properties. They fill the "Request access" form; JCM sets up their company and they publish their properties.`,
  },
  {
    title: "Create an account / sign in",
    audience: "guest",
    text: `• Create an account at /register (name, email, phone, password) and confirm the email.
• Sign in at /login with email and password. Forgot the password: /forgot-password sends a reset link.
• People who were already JCM leads may have an account created for them: on /login they can activate it with the code we send to their email or phone (the "Activate account" option).
• To submit a qualification, an application or schedule showings you must be signed in.`,
  },
  {
    title: "Your dashboard and profile",
    audience: "client",
    text: `• /dashboard shows your progress: qualification, application, upcoming showings and next steps.
• /profile lets you edit your name, phone and password. Your email is your login.`,
  },
  {
    title: "Your qualification",
    audience: "client",
    text: `/qualifications is the pre-screening form (step by step). Two paths: standard (income, employment, credit, rental history) or voucher holders (Section 8, MRVP, RAFT, HomeBASE, etc. with household size, adults, minors and their ages, eviction / court / debts / felony questions with an explanation). Your progress is saved automatically: if you leave it unfinished you continue where you left off. You can review and edit it after sending it. A completed qualification is required to schedule showings.`,
  },
  {
    title: "Your showings",
    audience: "client",
    text: `Schedule a showing from any apartment page (/apartments/{slug}) by picking a date and a 30-minute time slot (8:00am to 8:30pm). Maximum 3 showings per day. /showings lists your showings, where you can reschedule or cancel them.`,
  },
  {
    title: "Your rental application",
    audience: "client",
    text: `/applications is the full rental application (personal data, household, income, employment, references and documents). After you submit it our team reviews it and may send it to the property owner. You can open it again to review or update it.`,
  },
  {
    title: "Staff basics",
    audience: "staff",
    text: `• The admin panel has a left menu that only shows the modules you have permission to use. /dashboard shows the reports available for your account.
• /profile edits your name, phone and password.
• The language button translates the whole panel.
• If you need a module you don't see, ask your company owner or administrator to give you permission in Roles & Permissions.`,
  },
  {
    title: "Properties module",
    audience: { module: "properties" },
    text: `/admin/properties: list, search and filter your company's properties (status active, inactive, rented, to edit). "New property" (/admin/properties/new) opens the form: address (with map location), category (bedrooms), rent, bathrooms, square feet, available date, income ratio, pets, lease terms, parking, heating/cooling, laundry, amenities, utilities, description and photos (drag to reorder, mark the main photo). A property is only shown on the website when it is "active" and complete (category, ZIP code, square feet, available date and photos); otherwise it stays "to edit". Changes are copied to Airtable when you save. Each property shows its activity history.`,
  },
  {
    title: "Categories module",
    audience: { module: "categories" },
    text: `/admin/categories: create, edit and delete property categories (bedroom types such as Studio, 1 Bedroom...) with an icon. A category used by properties may not be deletable.`,
  },
  {
    title: "Clients module",
    audience: { module: "clients" },
    text: `/admin/clients: all the clients of your company with filters (status, agent, property of interest, account, lead stage, dates) and configurable columns; you can save views. Client statuses: New, Qualified, Showing, Application, Approved, Rejected, Disqualified, Rented. Open a client (/admin/clients/{id}) to see their profile, progress, qualification, application, showings, status history and internal notes; change their status, assign an agent, set the property of interest, add notes and send their application to property owners. Clients are synced with Airtable Leads every 5 minutes (also with "Sync leads now") and fully re-checked every night.`,
  },
  {
    title: "Qualifications module",
    audience: { module: "qualifications" },
    text: `/admin/qualifications: list and filter qualifications (standard, voucher, walk-in) with configurable columns. "New qualification" lets staff fill the form for a client ("Assign to user": choosing a client loads their saved progress) or as a walk-in without account. Open one to view, print or edit it. Qualifications are synced with Airtable INTAKE every 5 minutes (or "Sync qualifications now") and fully re-checked every night; edits on either side are copied to the other.`,
  },
  {
    title: "Applications module",
    audience: { module: "applications" },
    text: `/admin/applications: list and search rental applications; "New application" fills one for a client; open one to view, print or edit it and see its documents.`,
  },
  {
    title: "Showings module",
    audience: { module: "showings" },
    text: `/admin/showings: calendar/list of showings of the clients you work with. Create a showing for a client (date + 30-minute slot), change its status (pending, confirmed, completed, cancelled), reschedule or delete it. Open /admin/showings/{clientId} to see all showings of one client.`,
  },
  {
    title: "All showings permission",
    audience: { module: "showings_all" },
    text: `You can see the showings of every client of the company, not only the clients assigned to you.`,
  },
  {
    title: "Application reviews (owner portal)",
    audience: { module: "owner_reviews" },
    text: `/admin/owner-reviews: applications that JCM sent to your company for your properties. Open one to see the applicant's information and approve or reject it with a note.`,
  },
  {
    title: "Company activity",
    audience: { module: "company_activity" },
    text: `/admin/company-activity: history of what happened with your company's properties and clients (views, showings, applications, status changes) by period.`,
  },
  {
    title: "Users",
    audience: { module: "users" },
    text: `/admin/users: team members of your company. Add a user (name, email, role), choose extra or removed modules for them and edit their role or modules.`,
  },
  {
    title: "Roles & Permissions",
    audience: { module: "roles" },
    text: `/admin/roles: create roles for your company and choose which modules each role can use. A user gets the modules of their role plus any individual extra or removed module.`,
  },
  {
    title: "API for companies",
    audience: "owner",
    text: `/admin/api (company owner only): create API keys (read-only or read & write, optional expiry) so your own systems can use properties, clients, qualifications, applications and showings with the owner's permissions. The key is shown only once; revoke it any time. The "Usage" tab shows the request history. Documentation: /developers/api.`,
  },
  {
    title: "Platform administration",
    audience: "super_admin",
    text: `Super Admin only: /admin/companies (create and manage companies, owners, status, modules allowed for partners), /admin/audit-log (who did what), the company selector in the top bar (work inside one company or all), partner inquiries, Airtable sync panels in Properties, Clients and Qualifications, and API keys for any company.`,
  },
];

function allowed(audience: Audience, viewer: ChatViewer) {
  if (audience === "everyone") return true;
  if (audience === "guest") return viewer.kind === "guest";
  if (audience === "client") return viewer.kind === "client";
  if (audience === "staff") return viewer.kind === "staff";
  if (audience === "owner") return viewer.kind === "staff" && (viewer.isOwner || viewer.superAdmin);
  if (audience === "super_admin") return viewer.superAdmin;
  return viewer.kind === "staff" && (viewer.superAdmin || viewer.modules.includes(audience.module));
}

export function guideFor(viewer: ChatViewer) {
  return SECTIONS.filter((s) => allowed(s.audience, viewer))
    .map((s) => `## ${s.title}\n${s.text}`)
    .join("\n\n");
}

export function roleDescription(viewer: ChatViewer) {
  if (viewer.kind === "guest") return "a visitor who is NOT signed in";
  if (viewer.kind === "client") return `a client (renter) named ${viewer.name ?? "unknown"}`;
  const who = viewer.superAdmin
    ? "the platform Super Admin"
    : viewer.isOwner
      ? "the owner of the company"
      : "a staff member";
  const company = viewer.companyName ? ` of ${viewer.companyName}` : "";
  return `${who}${company} named ${viewer.name ?? "unknown"}, with these modules: ${
    viewer.superAdmin ? "all" : viewer.modules.join(", ") || "none"
  }`;
}

// Preguntas sugeridas al abrir el chat, según lo que el usuario puede hacer.
export function welcomeQuickReplies(viewer: Pick<ChatViewer, "kind" | "modules" | "superAdmin">) {
  if (viewer.kind === "guest") return ["Available apartments", "How do I apply?", "Requirements"];
  if (viewer.kind === "client")
    return ["What's my next step?", "My showings", "Available apartments"];
  const has = (m: string) => viewer.superAdmin || viewer.modules.includes(m);
  const out: string[] = [];
  if (has("showings")) out.push("Showings today");
  if (has("clients")) out.push("How many new clients?");
  if (has("properties")) out.push("How do I add a property?");
  out.push("What can I do here?");
  return out.slice(0, 4);
}
