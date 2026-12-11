import { describe, expect, it } from "vitest";
import {
  activePath,
  cleanQualificationData,
  validateAll,
  validatePage,
  filteredOptions,
  findField,
  SHOWING_TIMES,
  isFieldVisible,
} from "@/lib/forms/qualification-schema";
import {
  localToday,
  serverToday,
  qualificationErrors,
  validatedQualification,
  qualificationDataInput,
} from "@/lib/qualification-validation";
import {
  standardQualification as standard,
  voucherQualification as voucher,
} from "./qualification-fixtures";
const today = "2026-11-27";
function field(key: string) {
  const f = findField(key);
  if (!f) throw new Error("Missing field");
  return f;
}
describe("Qualification business rules", () => {
  it("uses the six standard steps", () =>
    expect(activePath(standard)).toEqual([
      "contact",
      "housing",
      "household",
      "employment",
      "background",
      "showing",
    ]));
  it.each([true, "true", 1, "1"])("uses only Contact, Voucher and Showing for voucher %s", (v) =>
    expect(activePath({ ...standard, has_voucher: v })).toEqual(["contact", "voucher", "showing"]),
  );
  it("accepts a complete standard form", () => expect(validateAll(standard, today)).toEqual({}));
  it("accepts a complete voucher form without standard fields", () =>
    expect(validateAll(voucher, today)).toEqual({}));
  it("requires voucher type only with a voucher", () => {
    expect(validatePage("contact", { ...standard, voucher_type: "" }, today)).toEqual({});
    expect(validatePage("contact", { ...voucher, voucher_type: "" }, today)).toHaveProperty(
      "voucher_type",
    );
  });
  it("removes the inactive branch before saving", () => {
    const cleaned = cleanQualificationData({
      ...standard,
      ...voucher,
      monthly_income: 9999,
      background_notes: "Hidden",
    });
    expect(cleaned).not.toHaveProperty("monthly_income");
    expect(cleaned).not.toHaveProperty("background_notes");
    expect(cleaned["has_voucher"]).toBe(true);
  });
  it("removes hidden conditional data before saving", () =>
    expect(
      cleanQualificationData({
        ...standard,
        pet_type_other: "Hidden",
        showing_date: "2099-12-10",
        showing_time: "8:00am / 8:30am",
      }),
    ).not.toHaveProperty("showing_date"));
  it("hides adult and minor counts for a single person", () => {
    expect(isFieldVisible(field("adults_count"), standard)).toBe(false);
    expect(isFieldVisible(field("minors_count"), standard)).toBe(false);
  });
  it("hides minors when all household members are adults", () =>
    expect(isFieldVisible(field("minors_count"), { people_count: "3", adults_count: "3" })).toBe(
      false,
    ));
  it("caps adults and employed count at household size", () => {
    for (const key of ["adults_count", "employed_count"])
      expect(filteredOptions(key, field(key), { people_count: "3" })).toEqual(["1", "2", "3"]);
  });
  it("caps minors at household size minus adults", () =>
    expect(
      filteredOptions("minors_count", field("minors_count"), {
        people_count: "4",
        adults_count: "2",
      }),
    ).toEqual(["1", "2"]));
  it("rejects tampered dependent counts on the server", () =>
    expect(
      qualificationErrors({ ...standard, people_count: "3", adults_count: "4" }, today),
    ).toHaveProperty("adults_count"));
  it.each([
    ["pet_type_other", { pet_type: "Other" }],
    ["income_other_explanation", { income_verification: ["Other"] }],
    ["ssn_itin_status", { credit_score: "No Credit History" }],
    ["references_explanation", { can_provide_references: "No" }],
    ["eviction_explanation", { had_eviction: "Yes" }],
    ["housing_court_explanation", { housing_court_history: "Yes" }],
    ["outstanding_debts_explanation", { outstanding_debts: "Yes" }],
    ["felony_explanation", { felony_convictions: "Yes" }],
  ])("requires conditional standard answer %s", (key, change) =>
    expect(validateAll({ ...standard, ...change }, today)).toHaveProperty(key),
  );
  it.each([
    ["members_explanation", { all_members_on_voucher: "No" }],
    ["authority_other_explanation", { housing_authority: "Other Massachusetts Housing Authority" }],
  ])("requires conditional voucher answer %s", (key, change) =>
    expect(validateAll({ ...voucher, ...change }, today)).toHaveProperty(key),
  );
  it("requires showing date and time only when scheduling now", () => {
    const errors = validateAll({ ...standard, schedule_now: "Yes" }, today);
    expect(errors).toHaveProperty("showing_date");
    expect(errors).toHaveProperty("showing_time");
    expect(validateAll(standard, today)).not.toHaveProperty("showing_date");
  });
  it("provides 25 half-hour showing slots from 8:00am through 8:30pm", () => {
    expect(SHOWING_TIMES).toHaveLength(25);
    expect(SHOWING_TIMES[0]).toBe("8:00am / 8:30am");
    expect(SHOWING_TIMES[24]).toBe("8:00pm / 8:30pm");
  });
  it("requires today or later in the browser", () => {
    expect(validateAll({ ...standard, move_in_date: "2026-11-26" }, today)).toHaveProperty(
      "move_in_date",
    );
    expect(validateAll({ ...standard, move_in_date: today }, today)).not.toHaveProperty(
      "move_in_date",
    );
  });
  it("uses yesterday UTC on the server including month boundaries", () => {
    expect(serverToday(new Date("2026-12-01T00:01:00Z"))).toBe("2026-11-30");
    expect(serverToday(new Date("2026-11-27T04:07:00Z"))).toBe("2026-11-26");
    expect(() =>
      validatedQualification({ ...standard, move_in_date: "2026-11-26" }, "2026-11-26"),
    ).not.toThrow();
  });
  it("uses the local calendar day in the browser", () =>
    expect(localToday(new Date(2026, 10, 27, 23, 59))).toBe("2026-11-27"));
  it("rejects impossible dates", () =>
    expect(qualificationErrors({ ...standard, move_in_date: "2099-02-31" }, today)).toHaveProperty(
      "move_in_date",
    ));
  it("rejects invalid phone, email and unknown selections", () => {
    const errors = validateAll(
      { ...standard, phone: "123", email: "invalid", cities: ["Atlantis"] },
      today,
    );
    for (const key of ["phone", "email", "cities"]) expect(errors).toHaveProperty(key);
  });
  it("converts money and trims visible text", () => {
    const clean = cleanQualificationData({
      ...standard,
      monthly_income: "1234.50",
      name: " Alex ",
    });
    expect(clean["monthly_income"]).toBe(1234.5);
    expect(clean["name"]).toBe("Alex");
  });
  it("rejects unknown keys, infinite money and oversized input", () => {
    expect(qualificationDataInput.safeParse({ ...standard, unknown: "x" }).success).toBe(false);
    expect(
      qualificationDataInput.safeParse({ ...standard, monthly_income: Infinity }).success,
    ).toBe(false);
    expect(
      qualificationDataInput.safeParse({ ...standard, move_reason: "x".repeat(5001) }).success,
    ).toBe(false);
  });
  it("rejects negative income and zero voucher household size", () => {
    expect(validateAll({ ...standard, monthly_income: -1 }, today)).toHaveProperty(
      "monthly_income",
    );
    expect(validateAll({ ...voucher, voucher_household_size: 0 }, today)).toHaveProperty(
      "voucher_household_size",
    );
  });
});
