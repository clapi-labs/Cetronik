"use client";
import { createContext, useContext } from "react";
import type { Me } from "./types";

/** Quién está usando el portal y con qué rol. Lo carga AppShell una vez al entrar. */
export const MeContext = createContext<Me | null>(null);

export const useMe = () => useContext(MeContext);

/** ¿Los avisos los envía una persona desde su WhatsApp? Es lo normal; solo cambia con WHATSAPP_MODE=api. */
export const useManualWhatsApp = () => useMe()?.whatsapp !== "api";

/** ¿Puede ver el dinero del negocio y los usuarios? Mientras no se sabe, no se muestra. */
export const useIsOwner = () => isOwnerRole(useMe()?.role);

/** El desarrollador puede todo lo del dueño. */
export const isOwnerRole = (role: string | undefined) => role === "OWNER" || role === "DEV";

/** ¿Puede cambiar datos? Cualquiera que haya entrado; mientras no se sabe quién es, no. */
export const useCanEdit = () => !!useMe();
