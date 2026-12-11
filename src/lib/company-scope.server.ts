import { getRequestHeader } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { COMPANY_HEADER, NO_COMPANY_SELECTED, effectiveCompany, isCompanyId } from "@/lib/company";

// Company the caller works in. Staff: always their own membership (anything the browser
// sends is ignored). Super Admin: the company chosen in the selector, or null = all companies.
export type CompanyScope = { platform: boolean; companyId: string | null };

function forbidden(message = "Access denied"): never {
  throw Object.assign(new Error(message), { statusCode: 403 });
}

export async function companyScope(userId: string): Promise<CompanyScope> {
  const [roles, member] = await Promise.all([
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).eq("role", "super_admin").limit(1),
    supabaseAdmin
      .from("company_members")
      .select("company_id")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle(),
  ]);
  if (roles.error || member.error) throw new Error("Couldn't verify your company.");
  const platform = roles.data.length > 0;
  let requested: string | null = null;
  if (platform) {
    const header = getRequestHeader(COMPANY_HEADER);
    if (isCompanyId(header)) {
      const found = await supabaseAdmin.from("companies").select("id").eq("id", header).maybeSingle();
      requested = found.data?.id ?? null;
    }
  }
  const scope = effectiveCompany(platform, member.data?.company_id ?? null, requested);
  if (!scope.allowed) forbidden();
  return { platform, companyId: scope.companyId };
}

// Company a new record is saved in. Super Admin in "All companies" must pick one.
export function writeCompany(scope: CompanyScope, chosen?: string | null): string {
  const id = scope.companyId ?? (scope.platform && isCompanyId(chosen) ? chosen : null);
  if (!id) throw new Error(NO_COMPANY_SELECTED);
  return id;
}

// Ids of the clients the scope can see; null = every client (Super Admin, all companies).
export async function scopeClientIds(scope: CompanyScope): Promise<string[] | null> {
  if (!scope.companyId) return null;
  const ids: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await supabaseAdmin
      .from("company_clients")
      .select("client_id")
      .eq("company_id", scope.companyId)
      .order("client_id")
      .range(offset, offset + 999);
    if (result.error) throw new Error("Couldn't load your clients.");
    ids.push(...result.data.map((row) => row.client_id));
    if (result.data.length < 1000) break;
  }
  return ids;
}

export async function clientInScope(scope: CompanyScope, clientId: string) {
  if (!scope.companyId) return true;
  const link = await supabaseAdmin
    .from("company_clients")
    .select("client_id")
    .eq("company_id", scope.companyId)
    .eq("client_id", clientId)
    .maybeSingle();
  return Boolean(link.data);
}
export async function assertClientInScope(scope: CompanyScope, clientId: string, message = "Client not found.") {
  if (!(await clientInScope(scope, clientId))) forbidden(message);
}

// Company whose pipeline/notes apply to a client: the scope's, or the client's only company.
export async function clientCompany(scope: CompanyScope, clientId: string): Promise<string | null> {
  if (scope.companyId) {
    await assertClientInScope(scope, clientId);
    return scope.companyId;
  }
  const links = await supabaseAdmin.from("company_clients").select("company_id").eq("client_id", clientId).limit(2);
  return links.data?.length === 1 ? (links.data[0]?.company_id ?? null) : null;
}

// Returns the property's company after checking the caller may work with it.
export async function assertPropertyInScope(scope: CompanyScope, propertyId: string): Promise<string> {
  const property = await supabaseAdmin.from("properties").select("company_id").eq("id", propertyId).maybeSingle();
  if (!property.data || (scope.companyId && property.data.company_id !== scope.companyId))
    forbidden("Property not found.");
  return property.data.company_id;
}

export async function companyNames() {
  const result = await supabaseAdmin.from("companies").select("id,name");
  if (result.error) throw new Error("Couldn't load companies.");
  return new Map(result.data.map((company) => [company.id, company.name]));
}

// Every write Super Admin makes inside a company is recorded.
export async function auditPlatform(
  scope: CompanyScope,
  actor: string,
  companyId: string | null,
  action: string,
  entity: string,
  entityId: string | null,
  details: Exclude<Json, null> = {},
) {
  if (!scope.platform) return;
  const result = await supabaseAdmin.from("audit_log").insert({
    actor_id: actor,
    company_id: companyId,
    action,
    entity,
    entity_id: entityId,
    details,
  });
  if (result.error) console.error("[audit]", result.error.message);
}

// "All companies" lists: the companies each client belongs to, for the Company column.
export async function clientCompanyNames(scope: CompanyScope, clientIds: (string | null)[]) {
  const out: Record<string, string> = {};
  const ids = [...new Set(clientIds.filter((id): id is string => Boolean(id)))];
  if (!scope.platform || scope.companyId || !ids.length) return out;
  const links = await supabaseAdmin
    .from("company_clients")
    .select("client_id,company:companies(name)")
    .in("client_id", ids);
  for (const row of links.data ?? []) {
    const name = row.company?.name;
    if (!name) continue;
    const current = out[row.client_id];
    out[row.client_id] = current ? `${current}, ${name}` : name;
  }
  return out;
}

// JCM (empresa operadora) trabaja a los clientes sobre las propiedades de todas las empresas.
export async function isOperatorCompany(companyId: string | null) {
  if (!companyId) return false;
  const result = await supabaseAdmin
    .from("companies")
    .select("is_operator")
    .eq("id", companyId)
    .maybeSingle();
  return result.data?.is_operator === true;
}

// Empresa donde se trabaja a los clientes de una propiedad (JCM para las de socias).
export async function propertyWorkCompany(propertyId: string): Promise<string | null> {
  const result = await supabaseAdmin.rpc("work_company", { _property: propertyId });
  if (result.error) throw new Error("Couldn't verify the property.");
  return (result.data as string | null) ?? null;
}

// Trabajo con clientes (showings, propiedad de interés, aplicaciones): la propiedad
// debe trabajarse en la empresa del usuario.
export async function assertPropertyWorkable(scope: CompanyScope, propertyId: string) {
  const work = await propertyWorkCompany(propertyId);
  if (!work || (scope.companyId && work !== scope.companyId)) forbidden("Property not found.");
  return work;
}

// Las categorías son las mismas para todas las compañías: las de JCM (operadora).
// Sin empresa operadora, cada compañía usa las suyas.
export async function categoryCompany(fallback: string | null): Promise<string | null> {
  const result = await supabaseAdmin.rpc("operator_company");
  return (result.data as string | null) ?? fallback;
}
