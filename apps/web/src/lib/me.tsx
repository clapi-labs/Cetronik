"use client";
import { createContext, useContext } from "react";
import type { Me } from "./types";

/** Quién está usando el portal y con qué rol. Lo carga AppShell una vez al entrar. */
export const MeContext = createContext<Me | null>(null);

export const useMe = () => useContext(MeContext);

/** ¿Puede ver el dinero del negocio y los usuarios? Mientras no se sabe, no se muestra. */
export const useIsOwner = () => useMe()?.role === "OWNER";

/** ¿Puede cambiar datos? (el de solo lectura no) */
export const useCanEdit = () => {
  const me = useMe();
  return !!me && me.role !== "VIEWER";
};
