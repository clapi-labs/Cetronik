export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  return (await request<T>(path, init)).body;
}

/** Una lista paginada: la API manda el total de coincidencias en la cabecera X-Total-Count. */
export async function apiList<T>(path: string): Promise<{ items: T[]; total: number }> {
  const { body, res } = await request<T[]>(path);
  const total = Number(res.headers.get("X-Total-Count"));
  return { items: body, total: Number.isFinite(total) && total >= body.length ? total : body.length };
}

async function request<T>(path: string, init?: RequestInit): Promise<{ body: T; res: Response }> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: "same-origin",
      headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    // Sin red o servidor caído: el mensaje por defecto del navegador sale en inglés y no dice qué hacer.
    throw new ApiError(0, "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (body as { error?: string }).error ?? "Ocurrió un error");
  return { body: body as T, res };
}
