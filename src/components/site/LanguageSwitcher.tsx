import { useEffect, useState } from "react";
import { Check, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Selector de idioma con Google Translate (los mismos 22 idiomas de la web anterior).
export const LANGUAGES = [
  { code: "en", name: "English", flag: "🇺🇸" },
  { code: "es", name: "Español", flag: "🇪🇸" },
  { code: "pt", name: "Português", flag: "🇵🇹" },
  { code: "ht", name: "Kreyòl Ayisyen", flag: "🇭🇹" },
  { code: "zh-CN", name: "简体中文", flag: "🇨🇳" },
  { code: "vi", name: "Tiếng Việt", flag: "🇻🇳" },
  { code: "fr", name: "Français", flag: "🇫🇷" },
  { code: "de", name: "Deutsch", flag: "🇩🇪" },
  { code: "it", name: "Italiano", flag: "🇮🇹" },
  { code: "ar", name: "العربية", flag: "🇸🇦" },
  { code: "ru", name: "Русский", flag: "🇷🇺" },
  { code: "ja", name: "日本語", flag: "🇯🇵" },
  { code: "ko", name: "한국어", flag: "🇰🇷" },
  { code: "hi", name: "हिन्दी", flag: "🇮🇳" },
  { code: "tr", name: "Türkçe", flag: "🇹🇷" },
  { code: "pl", name: "Polski", flag: "🇵🇱" },
  { code: "nl", name: "Nederlands", flag: "🇳🇱" },
  { code: "el", name: "Ελληνικά", flag: "🇬🇷" },
  { code: "he", name: "עברית", flag: "🇮🇱" },
  { code: "th", name: "ไทย", flag: "🇹🇭" },
  { code: "id", name: "Bahasa Indonesia", flag: "🇮🇩" },
  { code: "uk", name: "Українська", flag: "🇺🇦" },
] as const;

export function currentLanguage(cookie: string) {
  const match = cookie.match(/(?:^|;\s*)googtrans=\/en\/([^;]+)/);
  const code = match?.[1] ? decodeURIComponent(match[1]) : "en";
  return LANGUAGES.some((l) => l.code === code) ? code : "en";
}

function writeCookie(value: string | null) {
  const host = location.hostname;
  for (const domain of ["", host, `.${host}`]) {
    const scope = `; path=/${domain ? `; domain=${domain}` : ""}`;
    document.cookie = value
      ? `googtrans=${value}; expires=${new Date(Date.now() + 365 * 864e5).toUTCString()}${scope}`
      : `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC${scope}`;
  }
}

// Google Translate cambia el texto de la página por fuera de React; esto evita que React
// falle al actualizar nodos que el traductor movió (problema conocido de React + Translate).
function protectReactFromTranslator() {
  const proto = Node.prototype as Node & { __jcmPatched?: boolean };
  if (proto.__jcmPatched) return;
  proto.__jcmPatched = true;
  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };
  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return node;
    return insertBefore.call(this, node, ref) as T;
  };
}

type GoogleWindow = {
  googleTranslateElementInit?: () => void;
  __jcmGtLoaded?: boolean;
  google?: { translate?: { TranslateElement?: new (o: object, id: string) => unknown } };
};

let scriptRequested = false;
let initialized = false;

// 1) Descarga el script de Google (sin traducir aún). Se llama apenas el usuario
//    pasa el mouse o toca el botón, para que al elegir idioma ya esté listo.
export function preloadTranslator() {
  if (typeof window === "undefined" || scriptRequested) return;
  scriptRequested = true;
  const w = window as unknown as GoogleWindow;
  // El script puede haber empezado a bajar desde el <head> (ver __root.tsx).
  if (document.querySelector("script[data-jcm-gt]")) return;
  w.googleTranslateElementInit ??= () => {
    w.__jcmGtLoaded = true;
  };
  const script = document.createElement("script");
  script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
  script.async = true;
  script.dataset["jcmGt"] = "1";
  document.head.appendChild(script);
}

function whenLoaded(): Promise<void> {
  const w = window as unknown as GoogleWindow;
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (w.google?.translate?.TranslateElement) return resolve();
      if (Date.now() - started > 15000) return reject(new Error("Translator timeout"));
      setTimeout(tick, 50);
    };
    tick();
  });
}

// 2) Crea el traductor (una sola vez) y espera el selector oculto de Google.
async function startTranslator(): Promise<HTMLSelectElement | null> {
  preloadTranslator();
  await whenLoaded();
  const w = window as unknown as GoogleWindow;
  if (!initialized && w.google?.translate?.TranslateElement) {
    initialized = true;
    protectReactFromTranslator();
    if (!document.getElementById("google_translate_element")) {
      const holder = document.createElement("div");
      holder.id = "google_translate_element";
      document.body.appendChild(holder);
    }
    new w.google.translate.TranslateElement(
      {
        pageLanguage: "en",
        includedLanguages: LANGUAGES.map((l) => l.code)
          .filter((c) => c !== "en")
          .join(","),
        autoDisplay: false,
      },
      "google_translate_element",
    );
  }
  const started = Date.now();
  while (Date.now() - started < 8000) {
    const combo = document.querySelector<HTMLSelectElement>("select.goog-te-combo");
    if (combo && combo.options.length > 1) return combo;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

// 3) Cambia el idioma sin recargar la página (mucho más rápido).
async function translateTo(code: string) {
  const combo = await startTranslator();
  if (!combo) return false;
  combo.value = code;
  combo.dispatchEvent(new Event("change"));
  return true;
}

export function LanguageSwitcher() {
  const [lang, setLang] = useState("en");
  useEffect(() => {
    const code = currentLanguage(document.cookie);
    setLang(code);
    if (code !== "en") void startTranslator();
  }, []);

  async function choose(code: string) {
    if (code === lang) return;
    if (code === "en") {
      // Volver al inglés original es más confiable recargando.
      writeCookie(null);
      location.reload();
      return;
    }
    writeCookie(`/en/${code}`);
    setLang(code);
    try {
      if (await translateTo(code)) return;
    } catch {
      /* si Google tarda demasiado, se usa la recarga */
    }
    location.reload();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="notranslate gap-1 px-2"
          onPointerEnter={preloadTranslator}
          onFocus={preloadTranslator}
          onTouchStart={preloadTranslator}
          aria-label="Change language"
          title="Change language"
          translate="no"
        >
          <Languages className="h-4 w-4" />
          <span className="text-xs font-bold uppercase">{lang.split("-")[0]}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="notranslate max-h-96 w-56 overflow-y-auto"
        translate="no"
      >
        {LANGUAGES.map((l) => (
          <DropdownMenuItem key={l.code} onSelect={() => void choose(l.code)} className="gap-2">
            <span aria-hidden="true">{l.flag}</span>
            <span>{l.name}</span>
            {l.code === lang && <Check className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
