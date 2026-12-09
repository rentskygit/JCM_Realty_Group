import { z } from "zod";

// Secciones del reporte: una por cada permiso (módulo) que puede tener un usuario.
export const REPORT_SECTIONS = {
  properties: {
    label: "Properties",
    icon: "bi-building",
    description: "Listings by status, most viewed and page views",
  },
  categories: {
    label: "Categories",
    icon: "bi-tags",
    description: "How properties are distributed by category",
  },
  clients: {
    label: "Clients",
    icon: "bi-people",
    description: "New clients and where they are in the rental process",
  },
  clients_assign: {
    label: "Client assignments",
    icon: "bi-person-check",
    description: "Assigned vs unassigned clients, by agent and property",
  },
  qualifications: {
    label: "Qualifications",
    icon: "bi-clipboard-check",
    description: "Qualifications submitted over time",
  },
  applications: {
    label: "Applications",
    icon: "bi-file-earmark-text",
    description: "Applications submitted over time",
  },
  documents_all: {
    label: "Client documents",
    icon: "bi-folder2-open",
    description: "Documents uploaded and clients with complete files",
  },
  showings: {
    label: "Showings",
    icon: "bi-calendar-check",
    description: "Showings by status, date and property",
  },
  showings_all: {
    label: "Showings by agent",
    icon: "bi-calendar-week",
    description: "Showings of every agent's clients",
  },
  users: { label: "Users", icon: "bi-person-gear", description: "Users by role and sign-ups" },
  roles: {
    label: "Roles & Permissions",
    icon: "bi-shield-lock",
    description: "Users and permissions per role",
  },
} as const;
export type ReportKey = keyof typeof REPORT_SECTIONS;
export const REPORT_KEYS = Object.keys(REPORT_SECTIONS) as ReportKey[];

export function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}
export function daysAgoISO(days: number) {
  const d = new Date(`${todayISO()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const reportSearch = z
  .object({
    // El router puede devolver la lista como texto ("a,b") o como arreglo (["a","b"]):
    // se aceptan ambos para que la página nunca falle al leer la URL.
    modules: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .catch(undefined)
      .transform((v) =>
        [...new Set(Array.isArray(v) ? v : (v ?? "").split(","))].filter(
          (k): k is ReportKey => k in REPORT_SECTIONS,
        ),
      ),
    from: isoDate.catch(() => daysAgoISO(89)).default(() => daysAgoISO(89)),
    to: isoDate.catch(() => todayISO()).default(() => todayISO()),
  })
  .transform((v) => (v.from > v.to ? { ...v, from: v.to, to: v.from } : v));
export type ReportSearch = z.infer<typeof reportSearch>;

export const reportInput = z.object({
  modules: z
    .array(z.enum(REPORT_KEYS as [ReportKey, ...ReportKey[]]))
    .min(1)
    .max(20),
  from: isoDate,
  to: isoDate,
});

export type Datum = { label: string; value: number };
export type ReportChart = {
  title: string;
  kind: "bar" | "column" | "line";
  data: Datum[];
  unit?: string;
  empty?: string;
};
export type ReportSection = {
  key: ReportKey;
  stats: { label: string; value: number | string; hint?: string }[];
  charts: ReportChart[];
};

// Agrupa fechas en días, semanas o meses según el largo del rango.
export function bucketize(dates: string[], from: string, to: string): Datum[] {
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const mode = days <= 31 ? "day" : days <= 180 ? "week" : "month";
  const keyOf = (iso: string) => {
    const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
    if (mode === "month") return iso.slice(0, 7);
    if (mode === "week") {
      const offset = Math.floor((d.getTime() - start.getTime()) / (7 * 86_400_000));
      const w = new Date(start.getTime() + offset * 7 * 86_400_000);
      return w.toISOString().slice(0, 10);
    }
    return iso.slice(0, 10);
  };
  const buckets = new Map<string, number>();
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    const k = keyOf(new Date(t).toISOString());
    if (!buckets.has(k)) buckets.set(k, 0);
  }
  for (const d of dates) {
    const k = keyOf(d);
    if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + 1);
  }
  const fmt = (k: string) => {
    const d = new Date(`${k.length === 7 ? `${k}-01` : k}T12:00:00Z`);
    return mode === "month"
      ? d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
      : `${mode === "week" ? "Wk " : ""}${d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
  };
  return [...buckets].map(([k, value]) => ({ label: fmt(k), value }));
}

export function countBy<T>(rows: T[], key: (row: T) => string): Datum[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(key(r), (map.get(key(r)) ?? 0) + 1);
  return [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

export const titleCase = (v: string) =>
  v ? v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Unknown";
