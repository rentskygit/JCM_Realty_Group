import { queryOptions } from "@tanstack/react-query";
import { getPropertyForm } from "@/lib/property-form.functions";

export const propertyFormQuery = (id: string | null) => queryOptions({
  queryKey: ["admin-property-form", id], queryFn: () => getPropertyForm({ data: { id } }),
  staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false,
});