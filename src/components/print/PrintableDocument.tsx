import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export type PrintField = { label: string; value: string; long?: boolean };
export type PrintSection = { title: string; fields: PrintField[] };
export type PrintMeta = { label: string; value: string };

// Documento con el diseño del PDF del sistema anterior. Solo se ve al imprimir / guardar como PDF.
export function PrintableDocument({
  docType,
  title,
  subtitle,
  meta,
  sections,
}: {
  docType: string;
  title: string;
  subtitle: string;
  meta: PrintMeta[];
  sections: PrintSection[];
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div className="print-root" aria-hidden="true">
      <div className="print-brand">
        <div className="print-brand-name">
          JCM <span>Realty Group</span>
        </div>
        <div className="print-doc-type">{docType}</div>
      </div>
      <div className="print-title">
        <h1>{title}</h1>
        <div className="print-subtitle">{subtitle}</div>
      </div>
      <div className="print-meta">
        {meta.map((m) => (
          <div key={m.label} className="print-meta-item">
            <span className="print-label">{m.label}</span>
            <span className="print-meta-value">{m.value}</span>
          </div>
        ))}
      </div>
      {sections
        .filter((s) => s.fields.length)
        .map((s) => (
          <section key={s.title} className="print-section">
            <h2>{s.title}</h2>
            <div className="print-grid">
              {s.fields.map((f, i) => (
                <div
                  key={`${f.label}-${i}`}
                  className={f.long ? "print-field long" : "print-field"}
                >
                  <span className="print-label">{f.label}</span>
                  <div className="print-value">{f.value}</div>
                </div>
              ))}
            </div>
          </section>
        ))}
      <div className="print-footer">
        JCM Realty Group · Confidential {docType} · Generated {format(new Date(), "MMMM d, yyyy")}
      </div>
    </div>,
    document.body,
  );
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "document";

// Nombre de archivo sugerido al guardar: el navegador usa el título de la página.
export function pdfFileName(kind: string, name: string) {
  return `${kind}-${slug(name)}-${format(new Date(), "yyyyMMdd")}`;
}

export function DownloadPdfButton({ fileName }: { fileName: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        const previous = document.title;
        const restore = () => {
          document.title = previous;
          window.removeEventListener("afterprint", restore);
        };
        window.addEventListener("afterprint", restore);
        document.title = fileName;
        window.print();
      }}
      title="Download PDF"
    >
      <Download />
      Download PDF
    </Button>
  );
}
