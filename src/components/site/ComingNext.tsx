import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

export function ComingNext({ title }: { title: string }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center bg-gradient-beige px-4 py-24 text-center">
        <div>
          <p className="eyebrow text-copper">{title}</p>
          <h1 className="mt-3 text-4xl">Coming next</h1>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
