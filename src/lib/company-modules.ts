// Secciones del menú del panel, para mostrar los módulos de cada compañía agrupados.
export const MODULE_SECTIONS: { title: string; keys: string[] }[] = [
  { title: "Listings", keys: ["properties", "categories"] },
  {
    title: "Client management",
    keys: [
      "clients",
      "clients_assign",
      "qualifications",
      "applications",
      "documents_all",
      "showings",
      "showings_all",
    ],
  },
  { title: "Owner portal", keys: ["owner_reviews", "company_activity", "api"] },
  { title: "Access control", keys: ["users", "roles"] },
];
export const API_MODULE = {
  key: "api",
  name: "API",
  description: "API keys so the company's own systems can connect (company owner only)",
};
export type CompanyModule = {
  key: string;
  name: string;
  description: string | null;
  /** Lo que tendría sin configuración (JCM: todo; socias: solo los permitidos para socias) */
  defaultEnabled: boolean;
  enabled: boolean;
};
export function groupModules(modules: CompanyModule[]) {
  const used = new Set<string>();
  const groups = MODULE_SECTIONS.map((section) => ({
    title: section.title,
    modules: section.keys.flatMap((key) => {
      const m = modules.find((x) => x.key === key);
      if (!m) return [];
      used.add(key);
      return [m];
    }),
  }));
  const rest = modules.filter((m) => !used.has(m.key));
  if (rest.length) groups.push({ title: "Other", modules: rest });
  return groups.filter((g) => g.modules.length);
}
