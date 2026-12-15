import { useRouter, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendChatMessage } from "@/lib/chatbot.functions";
import { welcomeQuickReplies } from "@/lib/chatbot-guide";
import { CHAT_BOT_NAME, CHAT_WELCOME, safeChatUrl, type ChatAction } from "@/lib/chatbot-knowledge";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

type Message = {
  role: "user" | "assistant";
  content: string;
  quickReplies?: string[];
  actions?: ChatAction[];
  notice?: string;
};

const TOKEN =
  /(\/(?:apartments|qualifications|applications|register|login|profile|showings|dashboard|partners|forgot-password|developers|admin)(?:\/[a-z0-9-]+)*|[\w.+-]+@[\w-]+\.[\w.]+)/gi;

// Enlace interno sin recargar la página (las rutas vienen del texto del asistente).
function InternalLink({
  to,
  className,
  onNavigate,
  children,
}: {
  to: string;
  className: string;
  onNavigate: () => void;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onNavigate();
        router.history.push(to);
      }}
    >
      {children}
    </a>
  );
}

// Convierte rutas internas y correos en enlaces; el resto queda como texto (sin HTML).
function RichText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const nodes: ReactNode[] = [];
  text.split(TOKEN).forEach((part, i) => {
    if (i % 2 === 0) nodes.push(<Fragment key={i}>{part}</Fragment>);
    else if (part.includes("@"))
      nodes.push(
        <a key={i} href={`mailto:${part}`} className="underline">
          {part}
        </a>,
      );
    else
      nodes.push(
        <InternalLink key={i} to={part} className="underline" onNavigate={onNavigate}>
          {part}
        </InternalLink>,
      );
  });
  return <>{nodes}</>;
}

// Saludo según quién usa el chat (el servidor vuelve a verificar los permisos en cada pregunta).
function welcome(
  kind: "guest" | "client" | "staff",
  name: string | null,
  modules: string[],
  superAdmin: boolean,
): Message {
  const hi = name ? `Hi ${name.split(" ")[0]}! ` : "Hi! ";
  const content =
    kind === "guest"
      ? CHAT_WELCOME.message
      : kind === "client"
        ? `${hi}I'm ${CHAT_BOT_NAME}. I can help you with available apartments, your qualification, your showings and your application.`
        : `${hi}I'm ${CHAT_BOT_NAME}. Ask me how to do anything in the modules you have access to, or about your data (clients, showings, properties…).`;
  return {
    role: "assistant",
    content,
    quickReplies:
      kind === "guest"
        ? CHAT_WELCOME.quickReplies
        : welcomeQuickReplies({ kind, modules, superAdmin }),
  };
}

export function ChatbotWidget() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const send = useServerFn(sendChatMessage);
  const { user, profile, modules = [], loading } = useAuth();
  const roles = (profile?.role ?? "").split(",").map((r) => r.trim());
  const superAdmin = roles.includes("super_admin");
  const kind: "guest" | "client" | "staff" = !user
    ? "guest"
    : superAdmin || modules.length > 0 || roles.some((r) => r && r !== "client")
      ? "staff"
      : "client";
  const name = profile?.name ?? null;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<Message[]>([welcome("guest", null, [], false)]);
  const listRef = useRef<HTMLDivElement>(null);

  // Al entrar o salir de la cuenta (o cambiar de usuario) la conversación empieza de nuevo.
  const who = loading ? null : `${user?.id ?? "guest"}|${kind}|${modules.join(",")}`;
  useEffect(() => {
    if (who === null) return;
    setMessages([welcome(kind, name, modules, superAdmin)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  async function ask(question: string) {
    const message = question.trim().slice(0, 1000);
    if (!message || busy) return;
    const history = messages
      .slice(1)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2500) }));
    setMessages((m) => [...m, { role: "user", content: message }]);
    setText("");
    setBusy(true);
    try {
      const reply = await send({ data: { message, history, page: pathname } });
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: reply.message,
          quickReplies: reply.quickReplies,
          actions: reply.actions,
          notice: reply.notice,
        },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: "Sorry, I couldn't answer right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(text);
  }

  const last = messages[messages.length - 1];

  return (
    <div className="chatbot-widget fixed bottom-4 right-4 z-50 print:hidden">
      {open && (
        <section
          aria-label={CHAT_BOT_NAME}
          className="mb-3 flex h-[min(560px,calc(100vh-7rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-border bg-background shadow-xl"
        >
          <header className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div>
              <p className="font-semibold">{CHAT_BOT_NAME}</p>
              <p className="text-xs opacity-80">Usually replies instantly</p>
            </div>
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
              className="rounded p-1 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </header>
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.map((m, i) => (
              <div
                key={i}
                className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}
              >
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-line rounded-lg px-3 py-2 text-sm",
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface text-foreground",
                  )}
                >
                  {m.role === "assistant" ? (
                    <RichText text={m.content} onNavigate={() => setOpen(false)} />
                  ) : (
                    m.content
                  )}
                </div>
                {m.role === "assistant" && m.notice && (
                  <p className="mt-1 max-w-[85%] rounded-md border border-warning-border bg-warning px-2 py-1 text-xs text-warning-foreground">
                    Setup (only you see this): {m.notice}
                  </p>
                )}
                {m.role === "assistant" && m.actions && m.actions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.actions.map((a) => {
                      const url = safeChatUrl(a.url);
                      if (!url) return null;
                      return url.startsWith("/") ? (
                        <InternalLink
                          key={a.label}
                          to={url}
                          onNavigate={() => setOpen(false)}
                          className="rounded-md border border-primary px-2 py-1 text-xs font-medium hover:bg-primary hover:text-primary-foreground"
                        >
                          {a.label}
                        </InternalLink>
                      ) : (
                        <a
                          key={a.label}
                          href={url}
                          className="rounded-md border border-primary px-2 py-1 text-xs font-medium hover:bg-primary hover:text-primary-foreground"
                        >
                          {a.label}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="text-xs text-muted-foreground">{CHAT_BOT_NAME} is typing…</p>}
            {!busy &&
              last?.role === "assistant" &&
              last.quickReplies &&
              last.quickReplies.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {last.quickReplies.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void ask(q)}
                      className="rounded-full border border-border px-3 py-1 text-xs hover:border-primary"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
          </div>
          <form onSubmit={submit} className="flex gap-2 border-t border-border p-3">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type your question…"
              aria-label="Message"
              maxLength={1000}
              disabled={busy}
            />
            <Button type="submit" size="icon" aria-label="Send" disabled={busy || !text.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </section>
      )}
      <div className="flex justify-end">
        <Button
          type="button"
          size="icon"
          className="h-14 w-14 rounded-full shadow-lg"
          aria-label={open ? "Close chat" : "Open chat"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        </Button>
      </div>
    </div>
  );
}
