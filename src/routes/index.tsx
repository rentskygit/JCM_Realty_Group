import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mi Proyecto" },
      { name: "description", content: "Proyecto base listo para construir paso a paso." },
      { property: "og:title", content: "Mi Proyecto" },
      { property: "og:description", content: "Proyecto base listo para construir paso a paso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground">Mi Proyecto</h1>
        <p className="mt-3 text-muted-foreground">
          Proyecto en limpio, listo para construir paso a paso.
        </p>
      </div>
    </main>
  );
}
