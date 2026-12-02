import { z } from "zod";
import {
  cleanApplicationData,
  findAppField,
  validateApplication,
  type AppData,
} from "@/lib/forms/application-schema";

export { localToday } from "@/lib/qualification-validation";

// Fecha de hoy en Massachusetts, usada por el servidor para las reglas de fechas
export function applicationServerToday(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export const applicationDataInput = z
  .record(
    z.string().max(100),
    z.union([z.string().max(5000), z.number().finite().max(1e12), z.boolean(), z.null()]),
  )
  .superRefine((d, ctx) => {
    if (JSON.stringify(d).length > 65536)
      ctx.addIssue({ code: "custom", message: "Application is too large." });
    for (const [key, v] of Object.entries(d)) {
      const f = findAppField(key);
      if (!f || f.type === "heading") {
        ctx.addIssue({ code: "custom", path: [key], message: "Unknown field." });
        continue;
      }
      if (v === null || v === "") continue;
      const valid =
        f.type === "checkbox"
          ? typeof v === "boolean" ||
            ["true", "false", "1", "0", 1, 0].includes(v as string | number)
          : f.type === "number"
            ? typeof v === "number" || typeof v === "string"
            : typeof v === "string";
      if (!valid) ctx.addIssue({ code: "custom", path: [key], message: "Invalid field type." });
    }
  });

function isRealDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function applicationErrors(data: AppData, today: string) {
  const errors = validateApplication(data, today);
  const shape = applicationDataInput.safeParse(data);
  if (!shape.success)
    for (const issue of shape.error.issues) errors[String(issue.path[0] ?? "form")] = issue.message;
  for (const [key, value] of Object.entries(data)) {
    const f = findAppField(key);
    if (!f) continue;
    if (f.type === "date" && typeof value === "string" && value && !isRealDate(value))
      errors[key] = "Please select a valid date.";
    if (f.required && typeof value === "string" && value !== "" && !value.trim())
      errors[key] = `${f.label ?? key} is required.`;
  }
  return errors;
}

export function validatedApplication(data: AppData, today: string) {
  const errors = applicationErrors(data, today);
  if (Object.keys(errors).length)
    throw new Error(Object.values(errors)[0] ?? "Please complete all required fields.");
  return cleanApplicationData(data, today);
}

export const applicationFilters = z.object({
  search: z.string().trim().max(100).default(""),
  type: z.enum(["all", "tenant", "guarantor"]).default("all"),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .default(""),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .default(""),
  page: z.number().int().min(1).max(100000).default(1),
});
export type ApplicationFilters = z.infer<typeof applicationFilters>;
export const defaultApplicationFilters: ApplicationFilters = {
  search: "",
  type: "all",
  dateFrom: "",
  dateTo: "",
  page: 1,
};

export type ApplicationRecord = {
  id: string;
  user_id: string | null;
  last_edited_by: string | null;
  data: AppData;
  created_at: string | null;
  submitted_at: string | null;
  updated_at: string | null;
  applicant: { name: string | null; email: string | null } | null;
  editor: { name: string | null } | null;
};

export function applicationRecord(
  a: Omit<ApplicationRecord, "data"> & { data: unknown },
): ApplicationRecord {
  return {
    ...a,
    data: a.data && typeof a.data === "object" && !Array.isArray(a.data) ? (a.data as AppData) : {},
  };
}
