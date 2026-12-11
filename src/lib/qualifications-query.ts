import { queryOptions } from "@tanstack/react-query";
import {
  getMyQualification,
  getQualification,
  listQualifications,
  listClientUsers,
  getMyQualificationDraft,
} from "@/lib/qualifications.functions";
import type { QualificationFilters } from "@/lib/qualification-validation";
export const myQualificationQuery = queryOptions({
  queryKey: ["qualifications", "mine"],
  queryFn: () => getMyQualification(),
});
export const qualificationQuery = (id: string) =>
  queryOptions({
    queryKey: ["qualifications", "detail", id],
    queryFn: () => getQualification({ data: { id } }),
  });
export const qualificationsQuery = (filters: QualificationFilters) =>
  queryOptions({
    queryKey: ["qualifications", "list", filters],
    queryFn: () => listQualifications({ data: filters }),
  });
export const clientUsersQuery = queryOptions({
  queryKey: ["qualifications", "clients"],
  queryFn: () => listClientUsers(),
});
export const myQualificationDraftQuery = queryOptions({
  queryKey: ["qualifications", "draft", "mine"],
  queryFn: () => getMyQualificationDraft(),
});
