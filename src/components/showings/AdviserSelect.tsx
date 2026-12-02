import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { assignableAgentsQuery } from "@/lib/showings-query";
import { setClientAdviser } from "@/lib/showings.functions";

// Muestra el adviser del cliente. Con el permiso 'clients_assign' se puede cambiar desde aquí.
export function AdviserSelect({
  clientId,
  clientName,
  adviserId,
  adviserName,
  onSaved,
}: {
  clientId: string;
  clientName: string | null;
  adviserId: string | null;
  adviserName: string | null;
  onSaved?: (agentId: string | null) => Promise<void> | void;
}) {
  const { hasModule } = useAuth();
  const canAssign = hasModule("clients_assign");
  const agents = useQuery({ ...assignableAgentsQuery, enabled: canAssign });
  const save = useServerFn(setClientAdviser);
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);

  if (!canAssign) return <span>{adviserName ?? "Not assigned"}</span>;

  const options = [...(agents.data ?? [])];
  if (adviserId && !options.some((a) => a.id === adviserId))
    options.push({ id: adviserId, name: adviserName, email: null, roles: [] });

  async function change(value: string) {
    const agentId = value === "unassigned" ? null : value;
    if (agentId === adviserId) return;
    setSaving(true);
    try {
      await save({ data: { clientId, agentId } });
      toast.success("Adviser updated.");
      if (onSaved) await onSaved(agentId);
      else await qc.invalidateQueries({ queryKey: ["showings"] });
      await qc.invalidateQueries({ queryKey: ["clients"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update the adviser.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Select
      value={adviserId ?? "unassigned"}
      onValueChange={(v) => void change(v)}
      disabled={saving || agents.isLoading}
    >
      <SelectTrigger
        className="h-9 min-w-40"
        aria-label={`Adviser for ${clientName ?? "client"}`}
        title="Change adviser"
      >
        <SelectValue placeholder={adviserName ?? "Not assigned"} />
      </SelectTrigger>
      <SelectContent className="max-h-64 max-w-[calc(100vw-3rem)]">
        <SelectItem value="unassigned">Not assigned</SelectItem>
        {options.map((a) => (
          <SelectItem key={a.id} value={a.id}>
            {a.name ?? a.email ?? "Agent"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
