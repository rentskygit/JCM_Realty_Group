import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { profileSchema } from "@/lib/auth-validation";
export const savePersonalProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => profileSchema.parse(v))
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("profiles")
      .update(data)
      .eq("id", context.userId)
      .select("id")
      .single();
    if (result.error) throw new Error("Couldn't save your personal information.");
    return true;
  });
