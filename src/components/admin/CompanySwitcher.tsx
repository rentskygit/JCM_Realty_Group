import { useEffect, useState } from "react";
import { Building, Check, ChevronsUpDown, Globe2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useCompanyContext, useSelectedCompany, useSwitchCompany } from "@/hooks/useCompany";
import { isCompanyId } from "@/lib/company";

// Super Admin only: "Viewing: All companies / {company}", applied to every module.
export function CompanySwitcher() {
  const { data } = useCompanyContext();
  const selected = useSelectedCompany();
  const switchCompany = useSwitchCompany();
  const [open, setOpen] = useState(false);
  const companies = data?.companies ?? [];
  const current = companies.find((company) => company.id === selected) ?? null;
  // A link can open the panel inside a company (?company=<id>); a removed company resets to All.
  useEffect(() => {
    if (!data?.platform) return;
    const fromUrl = new URLSearchParams(window.location.search).get("company");
    if (isCompanyId(fromUrl) && companies.some((company) => company.id === fromUrl)) {
      void switchCompany(fromUrl);
      return;
    }
    if (selected && !companies.some((company) => company.id === selected)) void switchCompany(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.platform, companies.length]);
  if (!data?.platform) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="Company being viewed"
          className="h-10 min-w-0 max-w-[16rem] justify-between gap-2 sm:max-w-xs"
        >
          {current ? <Building className="shrink-0" /> : <Globe2 className="shrink-0" />}
          <span className="min-w-0 truncate">
            <span className="hidden text-muted-foreground sm:inline">Viewing: </span>
            {current?.name ?? "All companies"}
          </span>
          <ChevronsUpDown className="shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="Search companies…" />
          <CommandList>
            <CommandEmpty>No company found.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="All companies"
                onSelect={() => {
                  setOpen(false);
                  void switchCompany(null);
                }}
              >
                <Globe2 /> All companies
                {!current && <Check className="ml-auto" />}
              </CommandItem>
              {companies.map((company) => (
                <CommandItem
                  key={company.id}
                  value={`${company.name} ${company.id}`}
                  onSelect={() => {
                    setOpen(false);
                    void switchCompany(company.id);
                  }}
                >
                  <Building />
                  <span className="min-w-0 flex-1 truncate">{company.name}</span>
                  {company.status !== "active" && (
                    <span className="text-xs capitalize text-muted-foreground">{company.status}</span>
                  )}
                  {current?.id === company.id && <Check className="ml-auto" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// Always visible while Super Admin works inside one company, to avoid mistakes.
export function CompanyBanner() {
  const { data } = useCompanyContext();
  const selected = useSelectedCompany();
  const switchCompany = useSwitchCompany();
  const current = data?.companies.find((company) => company.id === selected);
  if (!data?.platform || !current) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-warning-border bg-warning px-4 py-2 text-sm text-warning-foreground sm:px-8"
    >
      <ShieldAlert className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        You are viewing <strong>{current.name}</strong> as Super Admin
      </span>
      <Button size="sm" variant="outline" className="bg-background" onClick={() => void switchCompany(null)}>
        Back to All companies
      </Button>
    </div>
  );
}

export function CompanyCell({ name }: { name: string | null | undefined }) {
  return name ? (
    <span className="inline-flex max-w-44 items-center gap-1 truncate rounded-md bg-muted px-2 py-1 text-xs font-medium" title={name}>
      {name}
    </span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}
