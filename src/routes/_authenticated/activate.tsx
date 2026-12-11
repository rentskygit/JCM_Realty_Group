import { createFileRoute } from "@tanstack/react-router";
import { ActivatePage } from "@/components/account/ActivatePage";

export const Route = createFileRoute("/_authenticated/activate")({
  head: () => ({ meta: [{ title: "Set up your account — JCM Realty Group" }] }),
  component: ActivatePage,
});
