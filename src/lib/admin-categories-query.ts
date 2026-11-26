import { queryOptions } from "@tanstack/react-query";
import { listAdminCategories, getAdminCategory } from "@/lib/admin-categories.functions";

export const adminCategoriesQuery = queryOptions({ queryKey: ["admin-categories"], queryFn: () => listAdminCategories() });
export const adminCategoryQuery = (id: string) => queryOptions({ queryKey: ["admin-category", id], queryFn: () => getAdminCategory({ data: { id } }) });
export const categoryRefreshKeys = ["admin-categories", "admin-category", "admin-properties", "admin-property-form", "apartments", "categories", "home-stats", "apartment-detail"];