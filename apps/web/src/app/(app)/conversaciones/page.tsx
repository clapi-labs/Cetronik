"use client";
import Link from "next/link";
import { ArrowLeft, BellOff, BellRing, Check, EllipsisVertical, MailOpen, MessagesSquare, Phone, Search, TriangleAlert } from "lucide-react";
import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { phoneLabel } from "@/lib/format";
import type { ChatMessage, ConversationItem, ThreadResponse } from "@/lib/types";
import { useRouter, useSearchParams } from "next/navigation";
import { Spinner } from "@/components/ui";
import { Bubble, MessageMenu, Sheet } from "@/components/chat/Bubble";
import { Composer } from "@/components/chat/Composer";

type Tab = "all" | "unread" | "help";
type Action = "pause" | "resume" | "resolve" | "read" | "unread";
const TABS: { key: Tab; label: string; empty: string }[] = [
  { key: "all", label: "Todos", empty: "Cuando un cliente escriba por WhatsApp, o el sistema le envíe un aviso, el chat aparece acá." },
  { key: "unread", label: "No leídos", empty: "No hay mensajes sin leer." },
  { key: "help", label: "Por responder", empty: "Ningún cliente está esperando respuesta." },
];
const inTab = (c: ConversationItem, t: Tab) => t === "all" || (t === "help" ? c.needsHelp : c.unread > 0);

const TZ = "America/Bogota";
const nameOf = (c: { name: string | null; phone: string }) => c.name ?? phoneLabel(c.phone);
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const sameDay = (a: Date, b: Date) => a.toLocaleDateString("es-CO", { timeZone: TZ }) === b.toLocaleDateString("es-CO", { timeZone: TZ });
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Busca por nombre, número, código del equipo o el último mensaje, sin importar tildes. */
function matches(c: ConversationItem, query: string) {
  const q = plain(query.trim());
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  return [c.name ?? "", ...c.names, c.lastText, ...c.orderCodes].some((v) => plain(v).includes(q)) || (digits.length >= 3 && /^[\d\s+()-]+$/.test(q) && c.phone.includes(digits));
}

function timeLabel(iso: string) {
  const d = new Date(iso);
  return sameDay(d, new Date())
    ? d.toLocaleTimeString("es-CO", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es-CO", { timeZone: TZ, day: "numeric", month: "short" });
}
function dayLabel(iso: string) {
  const d = new Date(iso);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (sameDay(d, new Date())) return "Hoy";
  if (sameDay(d, y)) return "Ayer";
  return d.toLocaleDateString("es-CO", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
}

/** Leer la dirección (?tel=) obliga a Next a esperar al navegador: por eso va dentro de Suspense. */
export default function ConversacionesPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Chats />
    </Suspense>
  );
}

function Chats() {
  const router = useRouter();
  const [list, setList] = useState<ConversationItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadResponse | null>(null);
  // El error de una acción (enviar, reaccionar) se muestra en el hilo: en el celular la lista está oculta.
  const [actionError, setActionError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [menuOf, setMenuOf] = useState<ChatMessage | null>(null);
  const [chatMenu, setChatMenu] = useState(false);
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
  const failHere = useCallback((e: unknown) => (e === null ? setActionError(null) : fail(e, setActionError)), [fail]);

  // La bandeja trae los chats recientes; el que se busca, el que se pidió abrir y el que está abierto se piden aparte.
  const tel = useSearchParams().get("tel");
  const queryRef = useRef("");
  queryRef.current = query.trim();
  const loadList = useCallback(async () => {
    const q = queryRef.current;
    const ask = new URLSearchParams({ ...(q && { q }), ...(tel && { tel }), ...(selectedRef.current && { id: selectedRef.current }) }).toString();
    try {
      const items = await api<ConversationItem[]>(`/conversations${ask && `?${ask}`}`);
      if (queryRef.current !== q) return; // ya se está buscando otra cosa
      setList(items);
      setError(null);
    } catch (e) {
      fail(e);
    } finally {
      setLoaded(true);
    }
  }, [fail, tel]);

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
      failHere(e);
    }
  }

  // Bandeja y chat abierto se refrescan solos.
  useEffect(() => {
    void loadList();
    const id = setInterval(() => !document.hidden && void loadList(), 8_000);
    return () => clearInterval(id);
  }, [loadList]);
  useEffect(() => {
    if (!query.trim()) return;
    const id = setTimeout(() => void loadList(), 300);
    return () => clearTimeout(id);
  }, [query, loadList]);
  // Con un mensaje saliendo se mira cada segundo, para que el reloj cambie a enviado enseguida.
  const sending = !!thread?.messages.some((m) => m.role !== "CUSTOMER" && m.status === "QUEUED" && new Date(m.scheduledAt).getTime() - Date.now() <= 60_000);
  useEffect(() => {
    if (!selectedId) return;
    void loadThread(selectedId);
    const id = setInterval(() => !document.hidden && void loadThread(selectedId), sending ? 1_000 : 5_000);
    return () => clearInterval(id);
  }, [selectedId, loadThread, sending]);

  // «Abrir chat» (detalle de un equipo, avisos) llega con ?tel=<celular>: se abre ese chat apenas carga la bandeja, una
  // sola vez. Se lee con useSearchParams: window.location todavía tiene la dirección anterior al entrar por un enlace.
  const openedTel = useRef<string | null>(null);
  useEffect(() => {
    if (!tel || openedTel.current === tel || list.length === 0) return;
    openedTel.current = tel;
    const match = list.find((c) => c.phone === tel);
    if (match) setSelectedId(match.id);
  }, [list, tel]);
  const noChat = !!tel && !selectedId && list.length > 0 && !list.some((c) => c.phone === tel);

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
    setReplyTo(null);
    setMenuOf(null);
    setChatMenu(false);
    setSelectedId(id);
  }

  const selected = list.find((c) => c.id === selectedId) ?? null;

  // Tener el chat abierto lo marca como leído, también lo que llega mientras se está viendo.
  const unreadHere = selected?.unread ?? 0;
  useEffect(() => {
    if (!selectedId || !unreadHere || document.hidden) return;
    setList((prev) => prev.map((c) => (c.id === selectedId ? { ...c, unread: 0 } : c)));
    // Quien solo puede ver no lo puede marcar: no es un error que haya que mostrarle.
    void api(`/conversations/${selectedId}`, { method: "POST", body: JSON.stringify({ action: "read" }) }).catch(() => {});
  }, [selectedId, unreadHere]);

  async function act(action: Action) {
    if (!selected) return;
    const { id } = selected;
    // Optimista: el botón responde al toque y el refresco lo confirma.
    const patch: Record<Action, Partial<ConversationItem>> = {
      pause: { botPaused: true },
      resume: { botPaused: false, needsHelp: false, escalationReason: null },
      resolve: { needsHelp: false, escalationReason: null },
      read: { unread: 0 },
      unread: { unread: 1 },
    };
    const done: Partial<Record<Action, string>> = { pause: "Recordatorios en pausa para este cliente", resume: "Recordatorios activos otra vez", resolve: "Marcado como atendido" };
    setChatMenu(false);
    setActionError(null);
    // Si siguiera abierto, se marcaría como leído al instante.
    if (action === "unread") open(null);
    setList((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch[action] } : c)));
    try {
      await api(`/conversations/${id}`, { method: "POST", body: JSON.stringify({ action }) });
      setNotice(done[action] ?? null);
    } catch (e) {
      failHere(e);
    }
    void loadList();
    if (action !== "unread") void loadThread(id);
  }

  async function react(m: ChatMessage, emoji: string) {
    setMenuOf(null);
    setActionError(null);
    try {
      await api(`/messages/${m.id}/reaction`, { method: "POST", body: JSON.stringify({ emoji }) });
    } catch (e) {
      failHere(e);
    }
    if (selectedId) await loadThread(selectedId);
  }

  const visible = list.filter((c) => inTab(c, tab) && matches(c, query));
  const canWrite = thread?.openUntil ? new Date(thread.openUntil).getTime() > Date.now() : false;

  return (
    <div className="chat">
      <h1 className="sr-only">Chats</h1>
      <div className="chat-box">
        {/* Lista de chats */}
        <aside className={`chat-list${selected ? " hide" : ""}`} aria-label="Lista de chats">
          <label className="chat-search">
            <Search size={18} aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar chat o equipo" aria-label="Buscar un chat" />
          </label>
          <div className="tabs" role="tablist" aria-label="Filtrar chats">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="chat-rows no-scrollbar">
            {error && <p className="error" style={{ margin: 12 }} role="alert">{error}</p>}
            {noChat && <p className="notice" style={{ margin: 12 }} role="status">Todavía no hay un chat con este cliente.</p>}
            {!loaded && <Spinner />}
            {loaded && visible.length === 0 && !error && (
              <div className="empty">
                <MessagesSquare size={22} style={{ opacity: 0.6 }} />
                <p style={{ marginTop: 8 }}>{query.trim() ? "Ningún chat coincide con la búsqueda." : TABS.find((t) => t.key === tab)!.empty}</p>
              </div>
            )}
            {visible.map((c) => (
              <button key={c.id} className={`crow${c.id === selectedId ? " sel" : ""}${c.needsHelp ? " help" : ""}${c.unread ? " unread" : ""}${c.quoteAnswer ? ` q-${c.quoteAnswer.status.toLowerCase()}` : ""}`} onClick={() => open(c.id)}>
                <span className="avatar">{initials(nameOf(c)) || "#"}</span>
                <span className="txt">
                  <span className="l1">
                    <b>{nameOf(c)}</b>
                    <span>{timeLabel(c.lastMessageAt)}</span>
                  </span>
                  <span className="l2">
                    <span className="last">
                      {c.lastRole === "BOT" && "Automático: "}
                      {c.lastRole === "AGENT" && "Tú: "}
                      {c.lastText}
                    </span>
                    {c.unread > 0 && <span className="count" aria-label={`${c.unread} sin leer`}>{c.unread}</span>}
                  </span>
                  {(c.needsHelp || c.quoteAnswer || c.orderCodes.length > 0) && (
                    <span className="codes">
                      {c.quoteAnswer && <span className="ask">{c.quoteAnswer.status === "APPROVED" ? "Aprobó" : "Rechazó"}</span>}
                      {c.needsHelp && <span className="ask">Por responder</span>}
                      {c.orderCodes.slice(0, 3).map((code) => (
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
                <button className="iconbtn" onClick={() => setChatMenu(true)} aria-label="Opciones del chat"><EllipsisVertical size={20} /></button>
              </header>

              {selected.quoteAnswer && (
                <div className={`banner q-${selected.quoteAnswer.status.toLowerCase()}`} role="status">
                  <span style={{ flex: 1 }}>
                    <b>{selected.quoteAnswer.status === "APPROVED" ? "Aprobó" : "Rechazó"} la cotización de {selected.quoteAnswer.code}.</b>{" "}
                    {selected.quoteAnswer.status === "APPROVED" ? "Falta el pago." : "Falta responderle."}
                  </span>
                  <Link className="btn small ghost" href={`/equipos/${selected.quoteAnswer.orderId}`}>Ver equipo</Link>
                </div>
              )}
              {!selected.quoteAnswer && (selected.needsHelp || selected.botPaused) && (
                <div className="banner">
                  {selected.needsHelp ? <TriangleAlert size={14} /> : <BellOff size={14} />}
                  <span style={{ flex: 1 }}>{selected.needsHelp ? selected.escalationReason ?? "Está esperando respuesta" : "Recordatorios automáticos en pausa para este cliente."}</span>
                  <button className="btn small ghost" onClick={() => act(selected.needsHelp ? "resolve" : "resume")}>{selected.needsHelp ? "Marcar atendido" : "Reanudar"}</button>
                </div>
              )}

              <div className="msgs no-scrollbar">
                {thread?.hasOlder && <button className="more" onClick={() => void loadOlder()}>Cargar anteriores</button>}
                {!thread && <p className="chat-empty">Cargando…</p>}
                {messages.map((m, i) => (
                  <Fragment key={m.id}>
                    {(i === 0 || dayLabel(messages[i - 1].createdAt) !== dayLabel(m.createdAt)) && <p className="day">{dayLabel(m.createdAt)}</p>}
                    <Bubble m={m} from={nameOf(selected)} onMenu={() => setMenuOf(m)} />
                  </Fragment>
                ))}
                <div ref={bottom} />
              </div>

              {actionError && <p className="error" role="alert" style={{ margin: "8px 12px" }}>{actionError}</p>}

              {thread && !canWrite ? (
                <div className="autobar">
                  <p>
                    <b>{thread.openUntil ? "Pasaron más de 24 horas desde su último mensaje." : "Este cliente todavía no ha escrito."}</b> WhatsApp solo deja escribirle cuando el cliente escribe primero. Los avisos del sistema sí le llegan.
                  </p>
                  <a className="btn small ghost" href={`tel:${selected.phone}`}><Phone size={14} /> Llamar</a>
                </div>
              ) : (
                <Composer
                  key={selected.id}
                  conversationId={selected.id}
                  replyTo={replyTo}
                  replyName={replyTo?.role === "CUSTOMER" ? nameOf(selected) : "Taller"}
                  onCancelReply={() => setReplyTo(null)}
                  onSent={() => Promise.all([loadThread(selected.id), loadList()])}
                  onError={failHere}
                />
              )}
            </>
          )}
        </section>
      </div>

      {menuOf && selected && (
        <MessageMenu
          m={menuOf}
          onClose={() => setMenuOf(null)}
          onReply={
            canWrite
              ? () => {
                  setReplyTo(menuOf);
                  setMenuOf(null);
                }
              : undefined
          }
          onReact={(emoji) => void react(menuOf, emoji)}
          onCopied={() => {
            setMenuOf(null);
            setNotice("Texto copiado");
          }}
        />
      )}
      {chatMenu && selected && (
        <Sheet label="Opciones del chat" onClose={() => setChatMenu(false)}>
          {selected.needsHelp && <button onClick={() => act("resolve")}><Check size={20} aria-hidden /> Marcar atendido</button>}
          <button onClick={() => act("unread")}><MailOpen size={20} aria-hidden /> Marcar como no leído</button>
          {selected.botPaused ? (
            <button onClick={() => act("resume")}><BellRing size={20} aria-hidden /> Reanudar recordatorios automáticos</button>
          ) : (
            <button onClick={() => act("pause")}><BellOff size={20} aria-hidden /> Pausar recordatorios automáticos</button>
          )}
        </Sheet>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={15} style={{ color: "var(--gold)" }} /> {notice}
        </div>
      )}
    </div>
  );
}
