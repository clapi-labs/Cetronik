"use client";
import { Activity, BarChart3, Bell, BellRing, CircleDollarSign, KeyRound, LayoutGrid, LogOut, MessagesSquare, Receipt, Send, Store, Tags, Users, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import logotipo from "@/assets/logotipo-clapi.svg";
import { api, ApiError } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { ROLE_LABEL } from "@/lib/format";
import { isOwnerRole, MeContext } from "@/lib/me";
import type { Me } from "@/lib/types";
import { Spinner } from "./ui";
import { AppBridge, AppSetup } from "./AppSetup";

interface NavItem {
  href: string;
  label: string;
  /** Nombre corto para la barra inferior del celular, donde no cabe el largo. */
  short?: string;
  icon: LucideIcon;
  /** El dinero del negocio: solo lo ve el dueño (#30). */
  ownerOnly?: boolean;
  /** Cómo va el sistema: solo el desarrollador. En el celular van en el menú de arriba, no en la barra. */
  devOnly?: boolean;
  /** Solo en ese modo de WhatsApp: «Por enviar» (manual) o «Chats» (api). */
  mode?: "manual" | "api";
}

const NAV: NavItem[] = [
  { href: "/", label: "Equipos", icon: LayoutGrid },
  { href: "/por-enviar", label: "Por enviar", short: "Enviar", icon: Send, mode: "manual" },
  { href: "/conversaciones", label: "Chats", icon: MessagesSquare, mode: "api" },
  { href: "/recordatorios", label: "Recordatorios", short: "Avisos", icon: BellRing },
  // Lo que se cobra por cada arreglo: se usa al registrar equipos; solo el dueño lo cambia.
  { href: "/precios", label: "Lista de precios", short: "Precios", icon: Tags },
  { href: "/contabilidad", label: "Contabilidad", short: "Cuentas", icon: BarChart3, ownerOnly: true },
  { href: "/gastos", label: "Gastos", icon: Receipt, ownerOnly: true },
  // Venta de productos: una línea de negocio aparte, con su inventario y su propio cierre.
  { href: "/almacen", label: "Almacén", icon: Store },
  { href: "/salud", label: "Salud del sistema", icon: Activity, devOnly: true },
  { href: "/costos", label: "Costos", icon: CircleDollarSign, devOnly: true },
];

const isActive = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" || pathname.startsWith("/equipos") : pathname.startsWith(href);

/** La firma de CLAPI: su logotipo oficial (blanco con el punto amarillo) y "SOLUTIONS" debajo. */
function Signature({ intro, left }: { intro?: string; left?: boolean }) {
  return (
    <div className={`signature${left ? " left" : ""}`}>
      {intro && <small>{intro}</small>}
      <Image src={logotipo} alt={BRAND.platform.name} loading="eager" priority />
      <p>{BRAND.platform.product}</p>
    </div>
  );
}

function ClientLogo() {
  // PNG pequeño servido tal cual, igual que en CLAPI Dispatch.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={BRAND.client.logo} alt={BRAND.client.name} />;
}

function LiveStatus({ online }: { online: boolean }) {
  return (
    <span role="status" aria-label={online ? "En vivo" : "Sin conexión"} className={`live${online ? "" : " off"}`}>
      <span className="t">{online ? "En vivo" : "Sin conexión"}</span>
      <i />
    </span>
  );
}

/** La identidad de Cetronik. Al tocarla aparece "Cerrar sesión". */
function ClientMenu({ compact, me }: { compact?: boolean; me: Me | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
  }

  return (
    <div ref={box} className="menu-wrap">
      <button type="button" className={`client${compact ? " avatar" : ""}`} aria-label={compact ? BRAND.client.name : undefined} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="ident">
          <ClientLogo />
          {!compact && (
            <span>
              <b>{BRAND.client.name}</b>
              <span>{BRAND.client.tagline}</span>
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className={`menu down${compact ? " end" : ""}`} role="menu">
          <p>{BRAND.client.name}</p>
          {me && (
            <p className="who">
              {me.name} · {ROLE_LABEL[me.role]}
            </p>
          )}
          <button type="button" role="menuitem" onClick={() => (setOpen(false), router.push("/cuenta"))}>
            <KeyRound size={16} /> Cuenta
          </button>
          {me?.role === "DEV" &&
            NAV.filter((item) => item.devOnly).map(({ href, label, icon: Icon }) => (
              <button key={href} type="button" role="menuitem" onClick={() => (setOpen(false), router.push(href))}>
                <Icon size={16} /> {label}
              </button>
            ))}
          {isOwnerRole(me?.role) && (
            <button type="button" role="menuitem" onClick={() => (setOpen(false), router.push("/cuenta/usuarios"))}>
              <Users size={16} /> Usuarios
            </button>
          )}
          <button type="button" role="menuitem" className="out" onClick={logout}>
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [online, setOnline] = useState(true);
  const [needsHelp, setNeedsHelp] = useState(0);
  const [toSend, setToSend] = useState(0);
  const mode = me?.whatsapp === "api" ? "api" : "manual";
  const [urgent, setUrgent] = useState(0);
  const [reminders, setReminders] = useState(0);
  const [restock, setRestock] = useState(0);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((m) => (setMe(m), setReady(true)))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setReady(true); // error de red: se deja ver la pantalla y cada página muestra el suyo
      });
  }, [router]);

  // Cada pocos segundos: cuántos mensajes o chats esperan y si el servidor responde.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const tick = () =>
      Promise.all([
        api<{ count: number }>(mode === "api" ? "/conversations/needs-help" : "/outbox/count"),
        api<{ count: number }>("/orders/urgent"),
        api<{ count: number }>("/reminders/count"),
        api<{ count: number }>("/store/low-stock"),
      ])
        .then(([waiting, orders, recs, low]) => alive && ((mode === "api" ? setNeedsHelp : setToSend)(waiting.count), setUrgent(orders.count), setReminders(recs.count), setRestock(low.count), setOnline(true)))
        .catch((e) => {
          if (!alive) return;
          if (e instanceof ApiError && e.status === 401) router.replace("/login");
          else setOnline(false);
        });
    void tick();
    // Con la pestaña oculta no se consulta (gasta batería y datos); al volver se actualiza de inmediato.
    const id = setInterval(() => !document.hidden && void tick(), 15_000);
    const onVisible = () => !document.hidden && void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready, router, mode]);

  if (!ready) return <Spinner />;

  const flush = pathname.startsWith("/conversaciones"); // el chat usa toda la pantalla
  const BADGES: Record<string, number> = { "/por-enviar": toSend, "/conversaciones": needsHelp, "/": urgent, "/recordatorios": reminders, "/almacen": restock };
  const badge = (href: string) => BADGES[href] ?? 0;
  const bell =
    mode === "api"
      ? { href: "/conversaciones", count: needsHelp, label: needsHelp > 0 ? `Notificaciones: ${needsHelp} chat(s) piden ayuda` : "Notificaciones" }
      : { href: "/por-enviar", count: toSend, label: toSend > 0 ? `Notificaciones: ${toSend} mensaje(s) por enviar` : "Notificaciones" };
  // Sin saber aún el rol (error de red al entrar) se muestra lo de todos; la API decide de todas formas.
  const nav = NAV.filter((item) => (!item.mode || item.mode === mode) && (!item.ownerOnly || isOwnerRole(me?.role)) && (!item.devOnly || me?.role === "DEV"));

  return (
    <div className="app">
      {/* Escritorio: riel lateral con el azul de Cetronik. */}
      <aside className="rail" aria-label="Menú del negocio">
        <div className="logo">
          <ClientMenu me={me} />
        </div>
        <nav aria-label="Principal">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="navlink" aria-current={isActive(href, pathname) ? "page" : undefined}>
              <Icon size={18} />
              {label}
              {badge(href) > 0 && <span className="pill">{badge(href)}</span>}
            </Link>
          ))}
        </nav>
        <div className="foot">
          <LiveStatus online={online} />
          <Signature intro="Tecnología de" />
        </div>
      </aside>

      <div className="mainwrap">
        {/* Celular y tablet: cabecera azul con Cetronik a la izquierda y la firma de CLAPI SOLUTIONS a la derecha. */}
        <header className="head">
          <Signature left />
          <div className="head-right">
            <LiveStatus online={online} />
            <Link href={bell.href} className="hbtn" aria-label={bell.label}>
              <Bell size={19} />
              {bell.count > 0 && <span className="pill">{bell.count}</span>}
            </Link>
            <ClientMenu compact me={me} />
          </div>
        </header>

        <main className={`main no-scrollbar${flush ? " flush" : ""}`}>
          <MeContext value={me}>
            <AppBridge />
            {flush ? (
              children
            ) : (
              <div className="shell">
                {pathname === "/" && <AppSetup dismissible />}
                {children}
              </div>
            )}
          </MeContext>
        </main>

        {/* Celular y tablet: barra inferior, al alcance del pulgar. La sección activa va en su cápsula violeta. */}
        <nav className="tabbar" aria-label="Principal">
          {nav.filter((item) => !item.devOnly).map(({ href, label, short, icon: Icon }) => {
            const active = isActive(href, pathname);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}>
                <span className="cap">
                  <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                  {badge(href) > 0 && <span className="pill">{badge(href)}</span>}
                </span>
                {short ?? label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
