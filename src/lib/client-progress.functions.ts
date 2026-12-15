import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CLIENT_STATUS_LABELS, type ClientStatus } from "@/lib/clients";
import { showingToday } from "@/lib/showings";

export type ProgressStep = "account" | "qualification" | "showing" | "application" | "decision";
export type ClientProgress = {
  name: string | null;
  status: { key: string; label: string };
  qualification: { done: boolean; updatedAt: string | null; voucher: boolean; draft: boolean };
  showings: {
    total: number;
    upcoming: {
      id: string;
      date: string;
      time: string;
      status: string;
      property: string | null;
      slug: string | null;
    }[];
  };
  application: { done: boolean; updatedAt: string | null };
  completed: ProgressStep[];
  next: {
    step: ProgressStep | "done";
    title: string;
    text: string;
    to: "/qualifications" | "/apartments" | "/applications" | null;
    cta: string | null;
  };
};

// El cliente ve su propio avance (solo sus datos: todo se filtra por su usuario).
export const getMyProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ClientProgress> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = context.userId;
    const today = showingToday();
    const [profile, qual, draft, app, pipeline, upcoming, allShowings] = await Promise.all([
      supabaseAdmin.from("profiles").select("name").eq("id", id).maybeSingle(),
      supabaseAdmin
        .from("qualifications")
        .select("updated_at,data")
        .eq("user_id", id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("qualification_drafts")
        .select("updated_at")
        .eq("user_id", id)
        .maybeSingle(),
      supabaseAdmin
        .from("applications")
        .select("updated_at,submitted_at")
        .eq("user_id", id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("client_pipeline")
        .select("status,updated_at")
        .eq("client_id", id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("showings")
        .select("id,showing_date,showing_time,status,property:properties(address,city,slug)")
        .eq("user_id", id)
        .gte("showing_date", today)
        .neq("status", "cancelled")
        .order("showing_date")
        .order("time_order")
        .limit(5),
      supabaseAdmin
        .from("showings")
        .select("id", { count: "exact", head: true })
        .eq("user_id", id)
        .neq("status", "cancelled"),
    ]);

    const statusKey = (pipeline.data?.status ?? "new") as ClientStatus;
    const status = { key: statusKey, label: CLIENT_STATUS_LABELS[statusKey] ?? statusKey };
    const data = (qual.data?.data ?? {}) as Record<string, unknown>;
    const qualification = {
      done: Boolean(qual.data),
      updatedAt: qual.data?.updated_at ?? null,
      voucher: data["has_voucher"] === true,
      draft: !qual.data && Boolean(draft.data),
    };
    const application = { done: Boolean(app.data), updatedAt: app.data?.updated_at ?? null };
    const showings = {
      total: allShowings.count ?? 0,
      upcoming: (
        (upcoming.data ?? []) as unknown as {
          id: string;
          showing_date: string;
          showing_time: string;
          status: string;
          property: { address: string; city: string | null; slug: string } | null;
        }[]
      ).map((s) => ({
        id: s.id,
        date: s.showing_date,
        time: s.showing_time,
        status: s.status,
        property: s.property
          ? `${s.property.address}${s.property.city ? `, ${s.property.city}` : ""}`
          : null,
        slug: s.property?.slug ?? null,
      })),
    };

    const decided = ["approved", "rented"].includes(statusKey);
    const completed: ProgressStep[] = ["account"];
    if (qualification.done) completed.push("qualification");
    if (showings.total > 0) completed.push("showing");
    if (application.done) completed.push("application");
    if (decided) completed.push("decision");

    let next: ClientProgress["next"];
    if (!qualification.done)
      next = {
        step: "qualification",
        title: qualification.draft ? "Finish your qualification" : "Complete your qualification",
        text: qualification.draft
          ? "Your progress is saved — continue where you left off. It takes about 10 minutes."
          : "Tell us about your housing needs and income so we can match you with apartments. It takes about 10 minutes.",
        to: "/qualifications",
        cta: qualification.draft ? "Continue qualification" : "Start qualification",
      };
    else if (showings.total === 0)
      next = {
        step: "showing",
        title: "Schedule a showing",
        text: "Pick an apartment you like and choose a 30-minute slot to visit it (up to 3 per day).",
        to: "/apartments",
        cta: "Browse apartments",
      };
    else if (!application.done)
      next = {
        step: "application",
        title: "Submit your rental application",
        text: "Found the right place? Complete your application and upload your documents so our team can review it.",
        to: "/applications",
        cta: "Start application",
      };
    else if (statusKey === "rented")
      next = {
        step: "done",
        title: "Welcome home!",
        text: "Your rental is complete. Thank you for choosing JCM Realty Group.",
        to: null,
        cta: null,
      };
    else if (statusKey === "approved")
      next = {
        step: "decision",
        title: "You're approved!",
        text: "Our team will contact you to sign the lease and arrange your move-in.",
        to: null,
        cta: null,
      };
    else if (statusKey === "rejected" || statusKey === "disqualified")
      next = {
        step: "decision",
        title: "Let's find another option",
        text: "Your application wasn't approved for this property. Contact our team and we'll help you with other apartments.",
        to: "/apartments",
        cta: "Browse apartments",
      };
    else
      next = {
        step: "decision",
        title: "We're reviewing your application",
        text: "Our team usually replies within 24 business hours. You can still update your application if something changes.",
        to: "/applications",
        cta: "View application",
      };

    return {
      name: profile.data?.name ?? null,
      status,
      qualification,
      showings,
      application,
      completed,
      next,
    };
  });
