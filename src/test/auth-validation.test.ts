import { describe, it, expect } from "vitest";
import { passwordSchema, registerSchema } from "@/lib/auth-validation";
describe("Account validation", () => {
 it("requires at least 8 password characters", () => { expect(passwordSchema.safeParse({ password: "1234567", confirm: "1234567" }).success).toBe(false); expect(passwordSchema.safeParse({ password: "12345678", confirm: "12345678" }).success).toBe(true); });
 it("requires matching confirmation", () => { expect(passwordSchema.safeParse({ password: "12345678", confirm: "abcdefgh" }).success).toBe(false); });
 it("requires a real phone number at registration", () => { expect(registerSchema.safeParse({ name: "Example", email: "example@example.com", phone: "123", password: "12345678", confirm: "12345678" }).success).toBe(false); });
});
