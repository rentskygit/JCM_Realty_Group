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

// ---------------------------------------------------------------------------------------
// Google Translate cambia el texto de la página por fuera de React. Dos problemas conocidos:
//  1) React falla al actualizar nodos que el traductor movió → se protegen removeChild/insertBefore.
//  2) Lo que React muestra o cambia DESPUÉS de traducir (paneles que cargan luego, botones que
//     cambian de texto, avisos) se queda en inglés o con el texto viejo. Para eso:
//     - se recuerda qué <font> de Google reemplazó cada texto de React;
//     - si React cambia un texto ya traducido, se devuelve el texto original a su lugar;
//     - y se le pide a Google que traduzca de nuevo lo que quedó sin traducir.
// ---------------------------------------------------------------------------------------
let activeLanguage: string | null = null;
const replacedBy = new WeakMap<Text, Element>();
let retranslateTimer: ReturnType<typeof setTimeout> | null = null;
let lastRetranslate = 0;
// Mientras Google trabaja (justo después de pedirle traducir) sus propios cambios no cuentan;
// así no se entra en un ciclo. Si hubo cambios en ese rato, se revisa una vez más al final.
let busyUntil = 0;
let changedWhileBusy = false;
let followUps = 0;

const isGoogleNode = (node: Node | null) => {
  for (let n: Node | null = node; n; n = n.parentNode) {
    if (n.nodeType !== 1) continue;
    const el = n as Element;
    if (el.tagName === "FONT") return true;
    if (el.id === "google_translate_element" || el.classList.contains("skiptranslate")) return true;
    if (el.classList.contains("notranslate") || el.getAttribute("translate") === "no") return true;
  }
  return false;
};

// source: "react" = React cambió un texto (siempre cuenta); "observer" = algo nuevo apareció en
// la página (mientras Google trabaja puede ser suyo); "followUp" = revisión final.
function scheduleRetranslate(source: "react" | "observer" | "followUp") {
  if (!activeLanguage) return;
  if (source === "observer" && Date.now() < busyUntil) {
    changedWhileBusy = true;
    return;
  }
  if (source !== "followUp") followUps = 0;
  if (retranslateTimer) return;
  // Agrupa los cambios y no lo hace más de una vez por segundo
  const wait = Math.max(350, 1000 - (Date.now() - lastRetranslate));
  retranslateTimer = setTimeout(() => {
    retranslateTimer = null;
    lastRetranslate = Date.now();
    const combo = document.querySelector<HTMLSelectElement>("select.goog-te-combo");
    if (!combo || !activeLanguage) return;
    combo.value = activeLanguage;
    busyUntil = Date.now() + 1500;
    changedWhileBusy = false;
    combo.dispatchEvent(new Event("change"));
    // Lo que cambió mientras Google trabajaba se revisa al final (máximo 2 veces seguidas).
    setTimeout(() => {
      if (changedWhileBusy && followUps < 2) {
        followUps += 1;
        scheduleRetranslate("followUp");
      }
    }, 1600);
  }, wait);
}

// Si React cambió un texto que Google ya había reemplazado, vuelve a ponerlo en su lugar.
function restoreText(text: Text) {
  if (text.isConnected) return;
  const font = replacedBy.get(text);
  replacedBy.delete(text);
  const parent = font?.parentNode;
  if (font && parent && font.isConnected) parent.replaceChild(text, font);
}

function protectReactFromTranslator() {
  const proto = Node.prototype as Node & { __jcmPatched?: boolean };
  if (proto.__jcmPatched) return;
  proto.__jcmPatched = true;
  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      // React quita un texto que Google ya había reemplazado por su traducción: se quita también
      // la traducción; si no, queda pegada y se ve duplicada (p. ej. en los selectores de filtros).
      if (child.nodeType === 3) {
        const font = replacedBy.get(child as unknown as Text);
        if (font && font.parentNode === this) {
          replacedBy.delete(child as unknown as Text);
          removeChild.call(this, font);
        }
      }
      return child;
    }
    // Google pone su <font> antes del texto y luego quita el texto: se anota el reemplazo.
    if (activeLanguage && child.nodeType === 3) {
      const prev = child.previousSibling;
      if (prev && prev.nodeType === 1 && (prev as Element).tagName === "FONT")
        replacedBy.set(child as unknown as Text, prev as Element);
    }
    return removeChild.call(this, child) as T;
  };
  const replaceChild = proto.replaceChild;
  proto.replaceChild = function <T extends Node>(this: Node, node: Node, child: T): T {
    if (child.parentNode !== this) return child;
    if (
      activeLanguage &&
      child.nodeType === 3 &&
      node.nodeType === 1 &&
      (node as Element).tagName === "FONT"
    )
      replacedBy.set(child as unknown as Text, node as Element);
    return replaceChild.call(this, node, child) as T;
  };
  // Por si Google usa remove() en vez de removeChild()
  const textProto = CharacterData.prototype;
  const remove = textProto.remove;
  textProto.remove = function (this: CharacterData) {
    if (activeLanguage && this.nodeType === 3) {
      const prev = this.previousSibling;
      if (prev && prev.nodeType === 1 && (prev as Element).tagName === "FONT")
        replacedBy.set(this as Text, prev as Element);
    }
    return remove.call(this);
  };
  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) {
      // React quiere insertar junto a un texto que Google reemplazó: se restaura primero.
      if (ref.nodeType === 3) restoreText(ref as unknown as Text);
      if (ref.parentNode !== this) return node;
    }
    return insertBefore.call(this, node, ref) as T;
  };
  // React cambia los textos con nodeValue / data: si el texto estaba traducido, se restaura
  // el original (con el valor nuevo) y se pide traducirlo de nuevo.
  for (const [owner, key] of [
    [Node.prototype, "nodeValue"],
    [CharacterData.prototype, "data"],
    [Node.prototype, "textContent"],
  ] as const) {
    const desc = Object.getOwnPropertyDescriptor(owner, key);
    if (!desc?.set || !desc.get) continue;
    const set = desc.set;
    Object.defineProperty(owner, key, {
      ...desc,
      set(this: Node, value: string | null) {
        set.call(this, value);
        if (!activeLanguage || this.nodeType !== 3) return;
        const text = this as Text;
        if (!text.isConnected) restoreText(text);
        if (text.isConnected && !isGoogleNode(text.parentNode)) scheduleRetranslate("react");
      },
    });
  }
}

// Vigila lo que React agrega después de traducir (paneles, botones, avisos, diálogos).
let watching = false;
function watchNewContent() {
  if (watching) return;
  watching = true;
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (isGoogleNode(m.target)) continue;
      if (m.type === "characterData") return scheduleRetranslate("observer");
      for (const node of m.addedNodes) {
        if (node.nodeType === 1 && (node as Element).tagName === "FONT") continue;
        if (node.nodeType === 1 && isGoogleNode(node)) continue;
        if ((node.textContent ?? "").trim()) return scheduleRetranslate("observer");
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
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
      if (Date.now() - started > 60000) return reject(new Error("Translator timeout"));
      setTimeout(tick, 50);
    };
    tick();
  });
}

// 2) Crea el traductor una sola vez; Google traduce solo según la cookie "googtrans".
async function startTranslator() {
  preloadTranslator();
  await whenLoaded();
  const w = window as unknown as GoogleWindow;
  const TranslateElement = w.google?.translate?.TranslateElement;
  if (initialized || !TranslateElement) return;
  initialized = true;
  activeLanguage = currentLanguage(document.cookie);
  if (activeLanguage === "en") activeLanguage = null;
  protectReactFromTranslator();
  if (!document.getElementById("google_translate_element")) {
    const holder = document.createElement("div");
    holder.id = "google_translate_element";
    document.body.appendChild(holder);
  }
  new TranslateElement(
    {
      pageLanguage: "en",
      includedLanguages: LANGUAGES.map((l) => l.code)
        .filter((c) => c !== "en")
        .join(","),
      autoDisplay: false,
    },
    "google_translate_element",
  );
  if (activeLanguage) watchNewContent();
}

// El idioma elegido se recuerda en este navegador (cookie + localStorage), también al cerrar sesión.
const LANG_KEY = "jcm.lang";
function savedLanguage() {
  const fromCookie = currentLanguage(document.cookie);
  if (fromCookie !== "en") return fromCookie;
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored && LANGUAGES.some((l) => l.code === stored)) return stored;
  } catch {
    /* almacenamiento deshabilitado */
  }
  return "en";
}
function rememberLanguage(code: string) {
  try {
    localStorage.setItem(LANG_KEY, code);
  } catch {
    /* almacenamiento deshabilitado */
  }
}

// Traduce sin recargar la página: arranca el traductor (si no estaba) y cambia su idioma.
async function switchTo(code: string) {
  await startTranslator();
  if (activeLanguage === null) watchNewContent();
  activeLanguage = code;
  for (let i = 0; i < 100; i++) {
    const combo = document.querySelector<HTMLSelectElement>("select.goog-te-combo");
    if (combo && combo.options.length > 1) {
      if (combo.value !== code) {
        combo.value = code;
        combo.dispatchEvent(new Event("change"));
      }
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Translator not ready");
}

export function LanguageSwitcher() {
  const [lang, setLang] = useState("en");
  useEffect(() => {
    const code = savedLanguage();
    setLang(code);
    if (code === "en") return;
    if (currentLanguage(document.cookie) !== code) writeCookie(`/en/${code}`);
    switchTo(code).catch(() => undefined);
  }, []);

  function choose(code: string) {
    if (code === lang) return;
    rememberLanguage(code);
    if (code === "en") {
      // Volver al original requiere recargar (Google no deshace la traducción por completo).
      writeCookie(null);
      location.reload();
      return;
    }
    writeCookie(`/en/${code}`);
    setLang(code);
    switchTo(code).catch(() => location.reload());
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
          <DropdownMenuItem key={l.code} onSelect={() => choose(l.code)} className="gap-2">
            <span aria-hidden="true">{l.flag}</span>
            <span>{l.name}</span>
            {l.code === lang && <Check className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
