import { describe, expect, it } from "vitest";
import { bucketize, countBy, reportSearch } from "@/lib/dashboard";

describe("dashboard report helpers", () => {
  it("keeps only known modules and fixes reversed dates", () => {
    const s = reportSearch.parse({
      modules: "clients,hack,showings",
      from: "2026-12-10",
      to: "2026-12-01",
    });
    expect(s.modules).toEqual(["clients", "showings"]);
    expect(s.from).toBe("2026-12-01");
    expect(s.to).toBe("2026-12-10");
  });
  it("accepts the module list as an array and survives bad values", () => {
    expect(reportSearch.parse({ modules: ["users", "roles"] }).modules).toEqual(["users", "roles"]);
    expect(reportSearch.parse({ modules: [] }).modules).toEqual([]);
    expect(reportSearch.parse({ modules: 5, from: "x" }).modules).toEqual([]);
  });
  it("groups dates by day for short ranges and by month for long ones", () => {
    const days = bucketize(
      ["2026-12-01T10:00:00Z", "2026-12-01", "2026-12-05"],
      "2026-12-01",
      "2026-12-07",
    );
    expect(days).toHaveLength(7);
    expect(days[0]?.value).toBe(2);
    expect(bucketize([], "2026-01-01", "2026-12-31")).toHaveLength(12);
  });
  it("counts and sorts categories", () =>
    expect(countBy(["a", "b", "a"], (v) => v)).toEqual([
      { label: "a", value: 2 },
      { label: "b", value: 1 },
    ]));
});
