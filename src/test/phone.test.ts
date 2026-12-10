import { describe, expect, it } from "vitest";
import { formatPhone } from "@/lib/phone";

describe("formatPhone", () => {
  it("shows US numbers as (000) 000-0000", () => {
    expect(formatPhone("+16175550123")).toBe("(617) 555-0123");
    expect(formatPhone("617-555-0123")).toBe("(617) 555-0123");
    expect(formatPhone("16175550123")).toBe("(617) 555-0123");
  });
  it("keeps the country code for other countries", () =>
    expect(formatPhone("+573001234567")).toBe("+57 (300) 123-4567"));
  it("shows a dash when empty", () => {
    expect(formatPhone(null)).toBe("—");
    expect(formatPhone("")).toBe("—");
  });
});
