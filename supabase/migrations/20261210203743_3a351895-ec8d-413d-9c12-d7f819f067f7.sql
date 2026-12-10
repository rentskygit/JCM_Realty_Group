-- properties uses column-level SELECT grants (internal_restrictions stays hidden);
-- the new company column must be readable like the other listing columns.
grant select (company_id) on public.properties to anon, authenticated;