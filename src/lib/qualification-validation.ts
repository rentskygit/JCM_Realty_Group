import { z } from "zod";
import {
  cleanQualificationData,
  filteredOptions,
  findField,
  validateAll,
  activePath,
  isFieldVisible,
  QUALIFICATION_PAGES,
  upgradeQualificationData,
  type QualData,
} from "@/lib/forms/qualification-schema";
import { validFieldFilter } from "@/lib/qualification-list";
export function localToday(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function serverToday(date = new Date()) {
  return new Date(date.getTime() - 86400000).toISOString().slice(0, 10);
}
export const qualificationDataInput = z
  .record(
    z.string().max(100),
    z.union([
      z.string().max(5000),
      z.number().finite().max(1e12),
      z.boolean(),
      z.array(z.string().max(255)).max(100),
      z.null(),
    ]),
  )
  .superRefine((d, ctx) => {
    if (JSON.stringify(d).length > 65536)
      ctx.addIssue({ code: "custom", message: "Qualification is too large." });
    for (const [key, v] of Object.entries(d)) {
      const f = findField(key);
      if (!f) {
        ctx.addIssue({ code: "custom", path: [key], message: "Unknown field." });
        continue;
      }
      if (v === null || v === "") continue;
      const valid =
        f.type === "checkbox"
          ? typeof v === "boolean" ||
            ["true", "false", "1", "0", 1, 0].includes(v as string | number)
          : f.type === "multiselect"
            ? Array.isArray(v)
            : f.type === "number"
              ? typeof v === "number" || typeof v === "string"
              : typeof v === "string";
      if (!valid) ctx.addIssue({ code: "custom", path: [key], message: "Invalid field type." });
    }
  });
export function qualificationErrors(data: QualData, today: string) {
  const errors = validateAll(data, today);
  const shape = qualificationDataInput.safeParse(data);
  if (!shape.success)
    for (const issue of shape.error.issues) errors[String(issue.path[0] ?? "form")] = issue.message;
  for (const p of activePath(data))
    for (const [key, f] of Object.entries(QUALIFICATION_PAGES[p].fields)) {
      if (!isFieldVisible(f, data)) continue;
      if (
        f.type === "select" &&
        typeof data[key] === "string" &&
        data[key] &&
        !filteredOptions(key, f, data).includes(String(data[key]))
      )
        errors[key] = "Please select a valid option for your household.";
      if (f.type === "date" && typeof data[key] === "string" && data[key]) {
        const value = String(data[key]);
        const date = new Date(`${value}T12:00:00Z`);
        if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
          errors[key] = "Please select a valid date.";
      }
      if (f.required && typeof data[key] === "string" && !String(data[key]).trim())
        errors[key] = `${f.label} is required.`;
    }
  return errors;
}
export function validatedQualification(input: QualData, today: string) {
  const data = upgradeQualificationData(input);
  const errors = qualificationErrors(data, today);
  if (Object.keys(errors).length)
    throw new Error(Object.values(errors)[0] ?? "Please complete all required fields.");
  return cleanQualificationData(data);
}
export const qualificationFilters = z.object({
  search: z.string().trim().max(100).default(""),
  type: z.enum(["all", "voucher", "standard", "walkin"]).default("all"),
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
  // Filtros por cualquier pregunta del formulario: { campo: valor }. Los inválidos se descartan.
  fields: z
    .record(z.string().max(60), z.string().max(200))
    .catch({})
    .default({})
    .transform((f) =>
      Object.fromEntries(
        Object.entries(f)
          .filter(([k, v]) => validFieldFilter(k, v.trim()))
          .slice(0, 30)
          .map(([k, v]) => [k, v.trim()]),
      ),
    ),
});
export type QualificationFilters = z.infer<typeof qualificationFilters>;
export const defaultQualificationFilters: QualificationFilters = {
  search: "",
  type: "all",
  dateFrom: "",
  dateTo: "",
  page: 1,
  fields: {},
};
export type QualificationRecord = {
  id: string;
  user_id: string | null;
  last_edited_by: string | null;
  data: QualData;
  created_at: string | null;
  submitted_at: string | null;
  updated_at: string | null;
  applicant: { name: string | null; email: string | null } | null;
  editor: { name: string | null } | null;
};
