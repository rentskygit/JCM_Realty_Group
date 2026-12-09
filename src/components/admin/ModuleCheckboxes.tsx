import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { Database } from "@/integrations/supabase/types";

type Module = Database["public"]["Tables"]["modules"]["Row"];
// Solo un administrador puede otorgar estos módulos por primera vez.
const SENSITIVE_MODULES = ["users", "roles", "properties", "categories"];
export function ModuleCheckboxes({
  modules,
  value,
  onChange,
  fromRoles = [],
  fullAccess = false,
  canGrantSensitive = true,
  disabled = false,
}: {
  modules: Module[];
  value: string[];
  onChange: (value: string[]) => void;
  fromRoles?: string[];
  fullAccess?: boolean;
  canGrantSensitive?: boolean;
  disabled?: boolean;
}) {
  if (fullAccess) return <p className="py-3 font-medium text-success">Full access</p>;
  const groups = [...new Set(modules.map((m) => m.parent_key ?? ""))];
  const grantable = modules
    .filter((m) => m.is_active)
    .filter((m) => canGrantSensitive || !SENSITIVE_MODULES.includes(m.key) || value.includes(m.key))
    .map((m) => m.key);
  return (
    <div className="space-y-5">
      {!disabled && (
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() => onChange(grantable)}
          >
            Select all
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="underline-offset-2 hover:underline"
            onClick={() => onChange([])}
          >
            Clear all
          </button>
          {fromRoles.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                className="underline-offset-2 hover:underline"
                onClick={() => onChange(fromRoles)}
              >
                Reset to role defaults
              </button>
            </>
          )}
        </div>
      )}
      {groups.map((group) => (
        <fieldset key={group} className="space-y-3">
          <legend className="mb-3 text-sm font-semibold">
            {modules.find((m) => m.key === group)?.name ?? "Modules"}
          </legend>
          {modules
            // Se listan TODOS los módulos; los inactivos aparecen deshabilitados.
            .filter((m) => (m.parent_key ?? "") === group)
            .map((module) => (
              <div key={module.key} className="flex items-start gap-3">
                <Checkbox
                  id={`module-${module.key}`}
                  checked={value.includes(module.key)}
                  disabled={
                    disabled ||
                    !module.is_active ||
                    (!canGrantSensitive &&
                      SENSITIVE_MODULES.includes(module.key) &&
                      !value.includes(module.key))
                  }
                  onCheckedChange={(checked) =>
                    onChange(
                      checked ? [...value, module.key] : value.filter((key) => key !== module.key),
                    )
                  }
                />
                <div className="min-w-0">
                  <Label htmlFor={`module-${module.key}`} className="flex flex-wrap gap-2">
                    {module.name}
                    {!module.is_active && (
                      <span className="text-xs font-normal text-muted-foreground">inactive</span>
                    )}
                    {fromRoles.includes(module.key) &&
                      (value.includes(module.key) ? (
                        <span className="text-xs font-normal text-muted-foreground">from role</span>
                      ) : (
                        <span className="text-xs font-normal text-destructive">
                          removed from role
                        </span>
                      ))}
                  </Label>
                  {module.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{module.description}</p>
                  )}
                </div>
              </div>
            ))}
        </fieldset>
      ))}
    </div>
  );
}
