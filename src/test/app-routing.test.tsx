import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each([
    ["/admin/properties", "/_authenticated/admin/properties/"],
    ["/admin/properties/new", "/_authenticated/admin/properties/new"],
    ["/admin/properties/example-id/edit", "/_authenticated/admin/properties/$id/edit"],
    ["/admin/categories", "/_authenticated/admin/categories/"],
    ["/admin/categories/new", "/_authenticated/admin/categories/new"],
    ["/admin/categories/example-id/edit", "/_authenticated/admin/categories/$id/edit"],
    ["/admin/clients", "/_authenticated/admin/clients"],
    ["/admin/showings", "/_authenticated/admin/showings/"],
    ["/admin/showings/example-id", "/_authenticated/admin/showings/$userId"],
    ["/admin/users", "/_authenticated/admin/users"],
    ["/admin/roles", "/_authenticated/admin/roles"],
  ])("nests %s under the single authenticated admin layout", (path, leaf) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const ids = router.matchRoutes(path).map((match) => match.routeId);
    expect(ids).toContain("/_authenticated");
    expect(ids.filter((id) => id === "/_authenticated/admin")).toHaveLength(1);
    expect(ids.at(-1)).toBe(leaf);
  });

  it("keeps Dashboard outside the admin layout", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const ids = router.matchRoutes("/dashboard").map((match) => match.routeId);
    expect(ids.at(-1)).toBe("/_authenticated/dashboard");
    expect(ids).not.toContain("/_authenticated/admin");
  });
  it("keeps My Showings under authenticated account routes", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const ids = router.matchRoutes("/showings").map((match) => match.routeId);
    expect(ids).toContain("/_authenticated");
    expect(ids.at(-1)).toBe("/_authenticated/showings");
    expect(ids).not.toContain("/_authenticated/admin");
  });
});
