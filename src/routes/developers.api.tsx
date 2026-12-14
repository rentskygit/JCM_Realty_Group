import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Badge } from "@/components/ui/badge";
import { API_ACCESS_HELP, API_ACCESS_LABELS, RATE_LIMIT_PER_MINUTE } from "@/lib/api-keys";
import { API_BASE_URL, API_ERRORS, API_GROUPS, type ApiDocRoute } from "@/lib/api-docs";

const TITLE = "JCM Realty Group API — Developer documentation";
const DESCRIPTION =
  "Connect your company's systems to JCM Realty Group: properties, photos, clients, qualifications, applications, owner reviews and showings.";

export const Route = createFileRoute("/developers/api")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: ApiDocsPage,
});

const METHOD_STYLE: Record<ApiDocRoute["method"], string> = {
  GET: "bg-brand-blue/10 text-brand-blue border-brand-blue/20",
  POST: "bg-success/10 text-success border-success/30",
  PATCH: "bg-warning text-warning-foreground border-warning-border",
  PUT: "bg-warning text-warning-foreground border-warning-border",
  DELETE: "bg-destructive/10 text-destructive border-destructive/30",
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-border bg-muted p-4 text-xs leading-relaxed">
      <code>{children}</code>
    </pre>
  );
}

function Endpoint({ route }: { route: ApiDocRoute }) {
  return (
    <div className="border-t border-border py-6 first:border-t-0">
      <div className="flex flex-wrap items-center gap-3">
        <Badge
          variant="outline"
          className={`w-16 justify-center font-mono ${METHOD_STYLE[route.method]}`}
        >
          {route.method}
        </Badge>
        <code className="font-mono text-sm font-medium">{route.display}</code>
        {route.module && (
          <span className="text-xs text-muted-foreground">
            module: <code className="font-mono">{route.module}</code>
          </span>
        )}
        {route.method !== "GET" && (
          <span className="text-xs text-muted-foreground">Read &amp; write key</span>
        )}
      </div>
      <p className="mt-2 text-sm">{route.summary}</p>
      {route.query && (
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[12rem_1fr]">
          {route.query.map((q) => (
            <div key={q.name} className="contents">
              <dt>
                <code className="font-mono text-xs">{q.name}</code>
              </dt>
              <dd className="text-muted-foreground">{q.description}</dd>
            </div>
          ))}
        </dl>
      )}
      {route.body && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Body (JSON)</p>
          <Code>{route.body}</Code>
        </div>
      )}
      {route.notes && <p className="mt-3 text-sm text-muted-foreground">{route.notes}</p>}
    </div>
  );
}

function ApiDocsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="API sections" className="hidden lg:block">
            <div className="sticky top-24 space-y-1 text-sm">
              <a href="#start" className="block rounded px-2 py-1 hover:bg-muted">
                Getting started
              </a>
              <a href="#keys" className="block rounded px-2 py-1 hover:bg-muted">
                Keys and permissions
              </a>
              <a href="#responses" className="block rounded px-2 py-1 hover:bg-muted">
                Responses and errors
              </a>
              {API_GROUPS.map((g) => (
                <a
                  key={g.title}
                  href={`#${slug(g.title)}`}
                  className="block rounded px-2 py-1 hover:bg-muted"
                >
                  {g.title}
                </a>
              ))}
            </div>
          </nav>
          <div className="min-w-0">
            <h1 className="text-4xl">JCM Realty Group API</h1>
            <p className="mt-3 max-w-3xl text-lg text-muted-foreground">
              Connect your company's systems to the platform: properties and photos, clients,
              qualifications, applications, owner reviews and showings.
            </p>

            <section id="start" className="mt-12 scroll-mt-24">
              <h2 className="text-2xl">Getting started</h2>
              <ol className="mt-4 list-decimal space-y-2 pl-5">
                <li>
                  The company owner signs in to jcmrealtygroup.com and opens <b>Admin → API</b>.
                </li>
                <li>They create a key and copy it (it's shown only once).</li>
                <li>
                  Send it in every request in the{" "}
                  <code className="font-mono text-sm">Authorization</code> header.
                </li>
              </ol>
              <p className="mt-4 text-sm text-muted-foreground">Base URL</p>
              <Code>{API_BASE_URL}</Code>
              <p className="mt-4 text-sm text-muted-foreground">Example</p>
              <Code>{`curl ${API_BASE_URL}/properties?status=active \\
  -H "Authorization: Bearer jcm_YOUR_KEY"`}</Code>
              <Code>{`// JavaScript (from your server)
const res = await fetch("${API_BASE_URL}/me", {
  headers: { Authorization: \`Bearer \${process.env.JCM_API_KEY}\` },
});
const { data } = await res.json();`}</Code>
              <p className="mt-3 text-sm text-muted-foreground">
                Use the key only from your servers. Never put it in a web page or mobile app that
                other people can open.
              </p>
            </section>

            <section id="keys" className="mt-12 scroll-mt-24">
              <h2 className="text-2xl">Keys and permissions</h2>
              <p className="mt-3">
                A key belongs to one company and acts with the same permissions as that company's
                owner. If the owner doesn't have a module (for example Showings), the key can't use
                it either: check <code className="font-mono text-sm">GET /me</code> to see the
                modules available. You only see and change your own company's data.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {(["read", "write"] as const).map((a) => (
                  <div key={a} className="rounded-lg border border-border p-4">
                    <p className="font-medium">{API_ACCESS_LABELS[a]}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{API_ACCESS_HELP[a]}</p>
                  </div>
                ))}
              </div>
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
                <li>Keys can have an expiration date and can be revoked at any time.</li>
                <li>
                  Limit: {RATE_LIMIT_PER_MINUTE} requests per minute per key (headers
                  X-RateLimit-Limit and X-RateLimit-Remaining).
                </li>
                <li>Every request is recorded in the company's usage history for 90 days.</li>
              </ul>
            </section>

            <section id="responses" className="mt-12 scroll-mt-24">
              <h2 className="text-2xl">Responses and errors</h2>
              <p className="mt-3">
                Successful responses return JSON with a{" "}
                <code className="font-mono text-sm">data</code> field. Lists also include{" "}
                <code className="font-mono text-sm">meta</code>:
              </p>
              <Code>{`{
  "data": [ … ],
  "meta": { "page": 1, "limit": 20, "total": 57, "pages": 3 }
}`}</Code>
              <p className="mt-4">Errors return an HTTP status and an error object:</p>
              <Code>{`{
  "error": {
    "code": "invalid_request",
    "message": "Some fields are not valid.",
    "details": [{ "field": "zipCode", "message": "Enter a 5-digit ZIP code" }]
  }
}`}</Code>
              <div className="mt-4 overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted">
                    <tr>
                      <th className="p-3 font-medium">Status</th>
                      <th className="p-3 font-medium">Code</th>
                      <th className="p-3 font-medium">Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {API_ERRORS.map((e) => (
                      <tr key={e.code} className="border-b border-border last:border-0">
                        <td className="p-3 font-mono">{e.status}</td>
                        <td className="p-3 font-mono text-xs">{e.code}</td>
                        <td className="p-3 text-muted-foreground">{e.meaning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Ids are UUIDs. Dates use YYYY-MM-DD and times are returned in ISO 8601 (UTC).
              </p>
            </section>

            {API_GROUPS.map((g) => (
              <section key={g.title} id={slug(g.title)} className="mt-12 scroll-mt-24">
                <h2 className="text-2xl">{g.title}</h2>
                <p className="mt-2 text-muted-foreground">{g.description}</p>
                <div className="mt-4">
                  {g.routes.map((r) => (
                    <Endpoint key={`${r.method} ${r.path}`} route={r} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
