export function qualificationHead(name: string) {
  const title = `${name} — JCM Realty Group`;
  const description = `${name} for your JCM Realty Group rental account.`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}
