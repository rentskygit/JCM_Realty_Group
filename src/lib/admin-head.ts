export function adminHead(name: string) {
  const title = `${name} — JCM Realty Group Admin`;
  const description = `${name} management for JCM Realty Group administrators.`;
  return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] };
}