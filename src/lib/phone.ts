import { parsePhoneNumberFromString } from "libphonenumber-js";

// Formato único para mostrar teléfonos en toda la web: (000) 000-0000.
// Números de otro país (10 dígitos) se muestran con su código: +57 (300) 123-4567.
export function formatPhone(phone: string | null | undefined, empty = "—") {
  const raw = (phone ?? "").trim();
  if (!raw) return empty;
  const ten = (d: string) => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  const digits = raw.replace(/\D/g, "");
  if (!raw.startsWith("+")) {
    if (digits.length === 10) return ten(digits);
    if (digits.length === 11 && digits.startsWith("1")) return ten(digits.slice(1));
  }
  const parsed = parsePhoneNumberFromString(raw.startsWith("+") ? raw : `+${digits}`);
  if (parsed) {
    const national = String(parsed.nationalNumber);
    if (national.length === 10)
      return parsed.countryCallingCode === "1"
        ? ten(national)
        : `+${parsed.countryCallingCode} ${ten(national)}`;
    return parsed.formatInternational();
  }
  return raw;
}
