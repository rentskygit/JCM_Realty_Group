// Diseño único de los correos de JCM Realty Group (compatible con Gmail, Outlook y Apple Mail:
// tablas, estilos en línea y botón "a prueba de balas").
export const EMAIL_BRAND = {
  site: "https://jcmrealtygroup.com",
  logo: "https://jcmrealtygroup.com/brand/jcm-logo-horizontal.png",
  ink: "#111111",
  accent: "#A57A4F",
  muted: "#6B7280",
  line: "#E5E7EB",
  page: "#F4F4F5",
};

const escape = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailLayout(opts: {
  preheader: string;
  title: string;
  intro: string;
  /** Código grande (verificación) */
  code?: string;
  button?: { label: string; url: string };
  note?: string;
}) {
  const b = EMAIL_BRAND;
  const button = opts.button
    ? `<tr><td align="center" style="padding:8px 0 24px">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
          <td align="center" bgcolor="${b.ink}" style="border-radius:8px">
            <a href="${escape(opts.button.url)}" target="_blank" style="display:inline-block;padding:14px 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:8px">${escape(opts.button.label)}</a>
          </td></tr></table>
      </td></tr>
      <tr><td style="padding:0 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:${b.muted}">
        If the button doesn't work, copy and paste this link into your browser:<br>
        <a href="${escape(opts.button.url)}" style="color:${b.accent};word-break:break-all">${escape(opts.button.url)}</a>
      </td></tr>`
    : "";
  const code = opts.code
    ? `<tr><td align="center" style="padding:8px 0 24px">
        <div style="display:inline-block;padding:16px 28px;border:1px solid ${b.line};border-radius:12px;background:#FAFAFA;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:bold;letter-spacing:10px;color:${b.ink}">${escape(opts.code)}</div>
      </td></tr>`
    : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${escape(opts.title)}</title></head>
<body style="margin:0;padding:0;background:${b.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(opts.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${b.page}">
<tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px">
    <tr><td align="center" style="padding:0 0 20px">
      <a href="${b.site}" target="_blank"><img src="${b.logo}" width="180" alt="JCM Realty Group" style="display:block;border:0;width:180px;height:auto"></a>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${b.line};border-radius:16px;padding:36px 32px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td style="padding:0 0 4px"><div style="width:40px;height:4px;border-radius:2px;background:${b.accent}"></div></td></tr>
        <tr><td style="padding:16px 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:32px;font-weight:bold;color:${b.ink}">${escape(opts.title)}</td></tr>
        <tr><td style="padding:0 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#374151">${escape(opts.intro)}</td></tr>
        ${code}${button}
        ${opts.note ? `<tr><td style="padding:16px 0 0;border-top:1px solid ${b.line};font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:${b.muted}">${escape(opts.note)}</td></tr>` : ""}
      </table>
    </td></tr>
    <tr><td align="center" style="padding:24px 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:${b.muted}">
      JCM Realty Group · Massachusetts apartment rentals<br>
      <a href="${b.site}" style="color:${b.muted}">jcmrealtygroup.com</a> · <a href="${b.site}/apartments" style="color:${b.muted}">Browse apartments</a><br>
      This is an automatic message, please don't reply to it.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
