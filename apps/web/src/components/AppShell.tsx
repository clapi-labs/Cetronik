"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Spinner } from "./ui";

const TABS = [
  {
    href: "/",
    label: "Equipos",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="4" y="3" width="16" height="18" rx="2.5" />
        <circle cx="12" cy="13" r="4" />
        <path d="M8 7h.01M11 7h5" />
      </svg>
    ),
  },
  {
    href: "/contabilidad",
    label: "Contabilidad",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </svg>
    ),
  },
  {
    href: "/gastos",
    label: "Gastos",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6" />
      </svg>
    ),
  },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api<{ username: string }>("/auth/me")
      .then(() => setReady(true))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setReady(true); // error de red: se deja ver la pantalla y cada página muestra el suyo
      });
  }, [router]);

  if (!ready) return <Spinner />;

  const current = (href: string) => (href === "/" ? pathname === "/" || pathname.startsWith("/equipos") : pathname.startsWith(href));

  return (
    <>
      <div className="shell">{children}</div>
      <nav className="nav" aria-label="Principal">
        <div className="nav-inner">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} aria-current={current(t.href) ? "page" : undefined}>
              {t.icon}
              {t.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
