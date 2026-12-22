"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "./api";

/**
 * Carga un GET y redirige al login si la sesión venció.
 * - Si el path cambia (otro filtro, otra pestaña) no se muestran datos del path anterior mientras carga el nuevo.
 *   Con `path === null` se conserva lo último que se cargó (por ejemplo, un rango de fechas a medio escribir).
 * - Si dos cargas se cruzan, solo cuenta la última pedida: una respuesta lenta y vieja no pisa a una nueva.
 */
export function useApi<T>(path: string | null) {
  const router = useRouter();
  const [state, setState] = useState<{ path: string; value: T } | null>(null);
  const [failure, setFailure] = useState<{ path: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (path === null) return;
    const mine = ++latest.current;
    setLoading(true);
    try {
      const value = await api<T>(path);
      if (mine !== latest.current) return;
      setState({ path, value });
      setFailure(null);
    } catch (e) {
      if (mine !== latest.current) return;
      if (e instanceof ApiError && e.status === 401) router.replace("/login");
      else setFailure({ path, message: e instanceof Error ? e.message : "Ocurrió un error" });
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, [path, router]);

  // Al desmontar o cambiar de path, lo que esté en vuelo se descarta.
  const discardInFlight = useCallback(() => {
    latest.current++;
  }, []);
  useEffect(() => {
    void load();
    return discardInFlight;
  }, [load, discardInFlight]);

  const data = state && (path === null || state.path === path) ? state.value : null;
  const error = failure && (path === null || failure.path === path) ? failure.message : null;
  return { data, error, loading, reload: load };
}
