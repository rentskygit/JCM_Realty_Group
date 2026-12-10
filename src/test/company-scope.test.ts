import { describe, expect, it } from "vitest";
import { effectiveCompany, isCompanyId } from "@/lib/company";
import { propertyMediaPath, propertyMediaPathAllowed } from "@/lib/property-images";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const property = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

describe("company a request works in", () => {
  it("always uses the staff member's own company and ignores what the browser sends", () => {
    expect(effectiveCompany(false, A, B)).toEqual({ allowed: true, companyId: A });
    expect(effectiveCompany(false, A, null)).toEqual({ allowed: true, companyId: A });
  });
  it("denies a user who is neither Super Admin nor a member of a company", () => {
    expect(effectiveCompany(false, null, B)).toEqual({ allowed: false, companyId: null });
  });
  it("lets Super Admin choose a company, or all companies when none is chosen", () => {
    expect(effectiveCompany(true, null, B)).toEqual({ allowed: true, companyId: B });
    expect(effectiveCompany(true, null, null)).toEqual({ allowed: true, companyId: null });
    expect(effectiveCompany(true, null, "not-a-company")).toEqual({ allowed: true, companyId: null });
  });
  it("only accepts real company ids", () => {
    expect(isCompanyId(A)).toBe(true);
    expect(isCompanyId("1 or 1=1")).toBe(false);
    expect(isCompanyId(null)).toBe(false);
  });
});

describe("property photo paths", () => {
  it("stores new photos under the company and the property", () => {
    expect(propertyMediaPath(A, property, "x.png")).toBe(`${A}/${property}/x.png`);
    expect(propertyMediaPathAllowed(`${A}/${property}/x.png`, A, property)).toBe(true);
  });
  it("still accepts photos uploaded before companies existed", () => {
    expect(propertyMediaPathAllowed(`${property}/x.png`, A, property)).toBe(true);
  });
  it("rejects a photo placed in another company's or another property's folder", () => {
    expect(propertyMediaPathAllowed(`${B}/${property}/x.png`, A, property)).toBe(false);
    expect(propertyMediaPathAllowed(`${A}/${B}/x.png`, A, property)).toBe(false);
    expect(propertyMediaPathAllowed(`${A}/${property}/../x.png`, A, property)).toBe(false);
    expect(propertyMediaPathAllowed(`/${A}/${property}/x.png`, A, property)).toBe(false);
  });
});
