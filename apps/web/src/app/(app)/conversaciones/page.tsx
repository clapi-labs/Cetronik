"use client";
import { ArrowLeft, Ban, Bot, Check, CheckCheck, Clock, Hand, Headset, MessagesSquare, Phone, SendHorizontal, TriangleAlert } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { phoneLabel, waLink } from "@/lib/format";
import type { ChatMessage, ConversationItem, ThreadResponse } from "@/lib/types";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui";

type Tab = "all" | "help" | "mine";
const TABS: { key: Tab; label: string; empty: string }[] = [
  { key: "all", label: "Todos", empty: "Cuando un cliente escriba por WhatsApp, o el sistema le envíe un aviso, el chat aparece acá." },
  { key: "help", label: "Piden ayuda", empty: "Ningún cliente necesita ayuda en este momento." },
  { key: "mine", label: "Atiendes tú", empty: "No tienes ningún chat tomado. Toca «Intervenir» dentro de un chat para escribir tú." },
];
const inTab = (c: ConversationItem, t: Tab) => t === "all" || (t === "help" ? c.needsHelp : c.botPaused);

const TZ = "America/Bogota";
const nameOf = (c: { name: string | null; phone: string }) => c.name ?? phoneLabel(c.phone);
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const sameDay = (a: Date, b: Date) => a.toLocaleDateString("es-CO", { timeZone: TZ }) === b.toLocaleDateString("es-CO", { timeZone: TZ });

function timeLabel(iso: string) {
  const d = new Date(iso);
  return sameDay(d, new Date())
    ? d.toLocaleTimeString("es-CO", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es-CO", { timeZone: TZ, day: "numeric", month: "short" });
}
const messageTime = (iso: string) => new Date(iso).toLocaleTimeString("es-CO", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
function dayLabel(iso: string) {
  const d = new Date(iso);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (sameDay(d, new Date())) return "Hoy";
  if (sameDay(d, y)) return "Ayer";
  return d.toLocaleDateString("es-CO", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
}

/** Qué pasó con el mensaje: el color orienta, pero siempre va con texto. */
function StatusMark({ m }: { m: ChatMessage }) {
  if (m.role === "CUSTOMER") return null;
  if (m.status === "HELD") return <span className="meta wait"><Hand size={11} /> Retenido: atiendes tú</span>;
  if (m.status === "CANCELLED") return <span className="meta wait"><Ban size={11} /> No se envió: ya no aplicaba</span>;
  if (m.status === "FAILED") return <span className="meta wait"><TriangleAlert size={11} /> No se pudo enviar</span>;
  if (m.status === "QUEUED") {
    const later = new Date(m.scheduledAt).getTime() - Date.now() > 60_000;
    const when = later
      ? `${new Date(m.scheduledAt).toLocaleDateString("es-CO", { timeZone: TZ, weekday: "short" })} ${messageTime(m.scheduledAt)}`
      : null;
    return <span className="meta wait"><Clock size={11} /> {when ? `Se enviará ${when}` : "En cola"}</span>;
  }
  return (
    <span className="meta">
      {messageTime(m.createdAt)} {m.status === "SENT" ? <Check size={12} /> : <CheckCheck size={12} />}
    </span>
  );
}

/** WhatsApp marca la negrita con *asteriscos*: aquí se muestra como negrita real. */
function WhatsAppText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
        part.length > 2 && part.startsWith("*") && part.endsWith("*") ? <strong key={i}>{part.slice(1, -1)}</strong> : <Fragment key={i}>{part}</Fragment>,
      )}
    </>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  const mine = m.role !== "CUSTOMER";
  return (
    <div className={`row-msg${mine ? " mine" : ""}`}>
      <div className="bubble">
        {mine && (
          <p className={`who${m.role === "AGENT" ? " agent" : ""}`}>
            {m.role === "BOT" ? <Bot size={12} /> : <Headset size={12} />}
            {m.role === "BOT" ? "Automático" : m.by ? `Taller · ${m.by}` : "Taller"}
          </p>
        )}
        {m.orderCode && <span className="ord">Equipo {m.orderCode}</span>}
        <div><WhatsAppText text={m.text} /></div>
        {m.role === "CUSTOMER" || m.status === "SENT" || m.status === "DELIVERED" || m.status === "READ" ? (
          <span className="meta">
            {messageTime(m.createdAt)}
            {m.role !== "CUSTOMER" && (m.status === "SENT" ? <Check size={12} /> : <CheckCheck size={12} />)}
          </span>
        ) : (
          <StatusMark m={m} />
        )}
      </div>
    </div>
  );
}

export default function ConversacionesPage() {
  const router = useRouter();
  const [list, setList] = useState<ConversationItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadResponse | null>(null);
  // El error de una acción (enviar, intervenir) se muestra en el hilo: en el celular la lista está oculta.
  const [actionError, setActionError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const lastSeen = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const fail = useCallback(
    (e: unknown, show: (message: string) => void = setError) => {
      if (e instanceof ApiError && e.status === 401) router.replace("/login");
      else show(e instanceof Error ? e.message : "Ocurrió un error");
    },
    [router],
  );

  const loadList = useCallback(async () => {
    try {
      setList(await api<ConversationItem[]>("/conversations"));
      setError(null);
    } catch (e) {
      fail(e);
    } finally {
      setLoaded(true);
    }
  }, [fail]);

  const loadThread = useCallback(
    async (id: string) => {
      try {
        const t = await api<ThreadResponse>(`/conversations/${id}`);
        if (selectedRef.current !== id) return;
        // El refresco solo trae los últimos mensajes: los anteriores que ya se habían cargado se conservan.
        setThread((prev) => {
          const first = t.messages[0];
          const kept = prev && first ? prev.messages.filter((m) => m.createdAt < first.createdAt) : [];
          return kept.length ? { ...t, messages: [...kept, ...t.messages], hasOlder: prev!.hasOlder } : t;
        });
      } catch (e) {
        fail(e);
      }
    },
    [fail],
  );

  async function loadOlder() {
    const first = thread?.messages[0];
    if (!first || !selectedId) return;
    try {
      const t = await api<ThreadResponse>(`/conversations/${selectedId}?before=${encodeURIComponent(first.createdAt)}`);
      if (selectedRef.current !== selectedId) return;
      setThread((prev) => prev && { ...prev, messages: [...t.messages, ...prev.messages], hasOlder: t.hasOlder });
    } catch (e) {
      fail(e, setActionError);
    }
  }

  // Bandeja y chat abierto se refrescan solos.
  useEffect(() => {
    void loadList();
    const id = setInterval(() => !document.hidden && void loadList(), 8_000);
    return () => clearInterval(id);
  }, [loadList]);
  useEffect(() => {
    if (!selectedId) return;
    void loadThread(selectedId);
    const id = setInterval(() => !document.hidden && void loadThread(selectedId), 5_000);
    return () => clearInterval(id);
  }, [selectedId, loadThread]);

  // Desde el detalle de un equipo se llega con ?tel=<celular>: se abre ese chat apenas carga la bandeja.
  const wanted = useRef<string | null>(typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tel"));
  useEffect(() => {
    if (!wanted.current || list.length === 0) return;
    const match = list.find((c) => c.phone === wanted.current);
    wanted.current = null;
    if (match) setSelectedId(match.id);
  }, [list]);

  const messages = thread?.messages ?? [];
  // Baja al último mensaje solo cuando llega uno nuevo al final.
  useEffect(() => {
    const last = messages.at(-1)?.id ?? null;
    if (last && last !== lastSeen.current) {
      bottom.current?.scrollIntoView({ behavior: lastSeen.current ? "smooth" : "auto" });
      lastSeen.current = last;
    }
  });
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 2400);
    return () => clearTimeout(id);
  }, [notice]);

  function open(id: string | null) {
    lastSeen.current = null;
    setThread(null);
    setActionError(null);
    setText("");
    setSelectedId(id);
  }

  const selected = list.find((c) => c.id === selectedId) ?? null;

  async function act(action: "pause" | "resume" | "resolve") {
    if (!selected) return;
    // Optimista: el botón responde al toque y el refresco lo confirma.
    const patch =
      action === "pause" ? { botPaused: true } : action === "resume" ? { botPaused: false, needsHelp: false, escalationReason: null } : { needsHelp: false, escalationReason: null };
    setList((prev) => prev.map((c) => (c.id === selected.id ? { ...c, ...patch } : c)));
    setActionError(null);
    try {
      await api(`/conversations/${selected.id}`, { method: "POST", body: JSON.stringify({ action }) });
      setNotice(action === "pause" ? "Atiendes tú este chat" : action === "resume" ? "Chat devuelto al sistema" : "Marcado como atendido");
    } catch (e) {
      fail(e, setActionError);
    }
    void loadList();
    void loadThread(selected.id);
  }

  async function send() {
    if (!selected || !text.trim() || sending) return;
    setSending(true);
    setActionError(null);
    try {
      await api(`/conversations/${selected.id}/messages`, { method: "POST", body: JSON.stringify({ text }) });
      setText("");
      await Promise.all([loadThread(selected.id), loadList()]);
    } catch (e) {
      fail(e, setActionError);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat">
      <h1 className="sr-only">Chats</h1>
      <div className="chat-box">
        {/* Lista de chats */}
        <aside className={`chat-list${selected ? " hide" : ""}`} aria-label="Lista de chats">
          <div className="tabs" role="tablist" aria-label="Filtrar chats">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="chat-rows no-scrollbar">
            {error && <p className="error" style={{ margin: 12 }} role="alert">{error}</p>}
            {!loaded && <Spinner />}
            {loaded && list.filter((c) => inTab(c, tab)).length === 0 && !error && (
              <div className="empty">
                <MessagesSquare size={22} style={{ opacity: 0.6 }} />
                <p style={{ marginTop: 8 }}>{TABS.find((t) => t.key === tab)!.empty}</p>
              </div>
            )}
            {list
              .filter((c) => inTab(c, tab))
              .map((c) => (
                <button key={c.id} className={`crow${c.id === selectedId ? " sel" : ""}${c.needsHelp ? " help" : ""}`} onClick={() => open(c.id)}>
                  <span className="avatar">
                    {initials(nameOf(c)) || "#"}
                    {c.botPaused && <span className="flag">{c.needsHelp ? <TriangleAlert size={11} /> : <Headset size={11} />}</span>}
                  </span>
                  <span className="txt">
                    <span className="l1">
                      <b>{nameOf(c)}</b>
                      <span>{timeLabel(c.lastMessageAt)}</span>
                    </span>
                    <span className="l2" style={{ display: "block" }}>
                      {c.needsHelp ? (
                        <span className="ask">Necesita tu ayuda</span>
                      ) : c.botPaused ? (
                        <span className="ask" style={{ fontWeight: 500 }}>Atiendes tú</span>
                      ) : (
                        <>
                          {c.lastRole === "BOT" && "Automático: "}
                          {c.lastRole === "AGENT" && "Tú: "}
                          {c.lastText}
                        </>
                      )}
                    </span>
                    {c.orderCodes.length > 0 && (
                      <span className="codes">
                        {c.orderCodes.slice(0, 4).map((code) => (
                          <span key={code} className="mini">{code}</span>
                        ))}
                      </span>
                    )}
                  </span>
                </button>
              ))}
          </div>
        </aside>

        {/* Hilo */}
        <section className={`thread${selected ? " show" : ""}`}>
          {!selected ? (
            <div className="chat-empty">
              <MessagesSquare size={26} style={{ opacity: 0.5 }} />
              Elige una conversación
            </div>
          ) : (
            <>
              <header className="thread-head">
                <button className="iconbtn back" onClick={() => open(null)} aria-label="Volver">
                  <ArrowLeft size={20} />
                </button>
                <span className="avatar sm">{initials(nameOf(selected)) || "#"}</span>
                <div className="who">
                  <b>{nameOf(selected)}</b>
                  <span className="num">{phoneLabel(selected.phone)}</span>
                </div>
                <a className="iconbtn" href={`tel:${selected.phone}`} aria-label="Llamar"><Phone size={18} /></a>
                <a className="iconbtn" href={waLink(selected.phone)} target="_blank" rel="noopener noreferrer" aria-label="Abrir en WhatsApp"><MessagesSquare size={18} /></a>
                {selected.botPaused ? (
                  <span className="attending hide-sm"><Headset size={13} /> Atiendes tú</span>
                ) : (
                  <button className="take hide-sm" onClick={() => act("pause")}><Hand size={14} /> Intervenir</button>
                )}
              </header>

              {(selected.needsHelp || selected.botPaused) && (
                <div className="banner">
                  {selected.needsHelp ? <TriangleAlert size={14} /> : <Headset size={14} />}
                  <span style={{ flex: 1 }}>{selected.needsHelp ? selected.escalationReason ?? "Necesita tu ayuda" : "Atiendes tú: los avisos automáticos de este cliente quedan retenidos."}</span>
                  {selected.needsHelp && (
                    <button className="btn small ghost" onClick={() => act("resolve")}>Marcar atendido</button>
                  )}
                </div>
              )}

              <div className="msgs no-scrollbar">
                {thread?.hasOlder && <button className="more" onClick={() => void loadOlder()}>Cargar anteriores</button>}
                {!thread && <p className="chat-empty">Cargando…</p>}
                {messages.map((m, i) => (
                  <Fragment key={m.id}>
                    {(i === 0 || dayLabel(messages[i - 1].createdAt) !== dayLabel(m.createdAt)) && <p className="day">{dayLabel(m.createdAt)}</p>}
                    <Bubble m={m} />
                  </Fragment>
                ))}
                <div ref={bottom} />
              </div>

              {actionError && <p className="error" role="alert" style={{ margin: "0 12px 8px" }}>{actionError}</p>}

              {selected.botPaused ? (
                <div>
                  <div className="composer">
                    <textarea
                      value={text}
                      rows={1}
                      placeholder="Escribe un mensaje"
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 1024px)").matches) {
                          e.preventDefault();
                          void send();
                        }
                      }}
                    />
                    <button className="send" onClick={() => void send()} disabled={!text.trim() || sending} aria-label="Enviar">
                      <SendHorizontal size={18} />
                    </button>
                  </div>
                  <div className="autobar" style={{ borderTop: 0, paddingTop: 0 }}>
                    <button className="btn small ghost" onClick={() => act("resume")}><Bot size={14} /> Devolver al sistema</button>
                  </div>
                </div>
              ) : (
                <div className="autobar">
                  <Bot size={16} style={{ color: "var(--clapi)" }} />
                  <span>El sistema atiende este chat.</span>
                  <button className="take" onClick={() => act("pause")}><Hand size={14} /> Intervenir</button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      {notice && (
        <div className="toast" role="status">
          <Check size={15} style={{ color: "var(--gold)" }} /> {notice}
        </div>
      )}
    </div>
  );
}
