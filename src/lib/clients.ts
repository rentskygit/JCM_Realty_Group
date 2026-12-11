import { z } from "zod";
import { formatPhone } from "@/lib/phone";
// Estados del cliente, en orden del proceso de renta.
export const CLIENT_STATUSES = [
  "new",
  "qualified",
  "showing",
  "application",
  "approved",
  "rejected",
  "disqualified",
  "rented",
] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];
export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  new: "New",
  qualified: "Qualified",
  showing: "Showing",
  application: "Application",
  approved: "Approved",
  rejected: "Rejected",
  disqualified: "Disqualified",
  rented: "Rented",
};
export const CLIENT_STATUS_STYLES: Record<ClientStatus, string> = {
  new: "border-border bg-muted text-muted-foreground",
  qualified: "border-success/20 bg-success/10 text-success",
  showing: "border-warning-border bg-warning text-warning-foreground",
  application: "border-brand-blue/20 bg-brand-blue/10 text-brand-blue",
  approved: "border-success/40 bg-success/15 text-success",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
  disqualified: "border-destructive/40 bg-destructive/15 text-destructive",
  rented: "border-primary bg-primary text-primary-foreground",
};
export const AGENT_ROLES = ["super_admin", "admin", "adviser", "manager"];
const filterId = z.enum(["all", "unassigned"]).or(z.uuid());
export const clientsFilters = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", ...CLIENT_STATUSES]).default("all"),
  agent: filterId.default("all"),
  property: filterId.default("all"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export type ClientsFilters = z.infer<typeof clientsFilters>;
// Búsqueda de la página: filtros + cliente abierto (?view=<id>), que no afecta la lista.
export const clientsSearch = clientsFilters.extend({ view: z.uuid().optional().catch(undefined) });
export type ClientsSearch = z.infer<typeof clientsSearch>;
export const defaultClientsFilters: ClientsFilters = {
  search: "",
  status: "all",
  agent: "all",
  property: "all",
  page: 1,
};
export const assignmentInput = z.object({
  clientId: z.uuid(),
  agentId: z.uuid().nullable(),
  propertyId: z.uuid().nullable(),
});
export type Assignment = z.infer<typeof assignmentInput>;
export const clientStatus = z.enum(CLIENT_STATUSES);
export const clientRow = z.object({
  id: z.uuid(),
  // Company the row belongs to (a client can be in several companies; null = in none yet).
  company_id: z.uuid().nullable().optional().default(null),
  company_name: z.string().nullable().optional().default(null),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  status: clientStatus,
  qualification_id: z.uuid().nullable(),
  application_id: z.uuid().nullable(),
  assigned_adviser_id: z.uuid().nullable(),
  property_of_interest_id: z.uuid().nullable(),
  property: z
    .object({
      id: z.uuid(),
      address: z.string(),
      unit_type: z.string(),
      city: z.string().nullable(),
    })
    .nullable(),
  agent: z.object({ id: z.uuid(), name: z.string().nullable() }).nullable(),
  rented_property: z
    .object({
      id: z.uuid(),
      address: z.string(),
      unit_type: z.string(),
      city: z.string().nullable(),
    })
    .nullable()
    .optional()
    .default(null),
});
export const clientPage = z.object({ rows: z.array(clientRow), total: z.number().int().min(0) });
export type ClientRow = z.infer<typeof clientRow>;
export type Agent = { id: string; name: string | null; email: string | null; roles: string[] };
export type ClientProperty = {
  id: string;
  address: string;
  unit_type: string;
  city: string | null;
  state: string | null;
};
export function formatClientPhone(phone: string | null) {
  return formatPhone(phone);
}
export function roleLabel(role: string) {
  return role === "super_admin"
    ? "Super Admin"
    : role.charAt(0).toUpperCase() + role.slice(1).replace(/_/g, " ");
}
