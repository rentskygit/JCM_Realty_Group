export const LAYOUT_MODULES = [
  "properties",
  "categories",
  "clients",
  "qualifications",
  "applications",
  "showings",
  "users",
  "roles",
];
export const MODULE_ROUTES = [
  { key: "properties", path: "/admin/properties" },
  { key: "categories", path: "/admin/categories" },
  { key: "clients", path: "/admin/clients" },
  { key: "qualifications", path: "/admin/qualifications" },
  { key: "applications", path: "/admin/applications" },
  { key: "showings", path: "/admin/showings" },
  { key: "users", path: "/admin/users" },
  { key: "roles", path: "/admin/roles" },
] as const;
export function firstModuleRoute(modules: string[]) {
  return MODULE_ROUTES.find((item) => modules.includes(item.key))?.path ?? "/dashboard";
}
export function roleSlug(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
export function effectiveModules(
  roleModules: string[],
  overrides: { module_key: string; granted: boolean }[],
  keys: string[],
) {
  return keys.filter(
    (key) => overrides.find((o) => o.module_key === key)?.granted ?? roleModules.includes(key),
  );
}
export function moduleOverrides(fromRoles: string[], selected: string[], keys: string[]) {
  return keys.flatMap((key) =>
    fromRoles.includes(key) === selected.includes(key)
      ? []
      : [{ module_key: key, granted: selected.includes(key) }],
  );
}
