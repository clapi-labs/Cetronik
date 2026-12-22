"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, FileText, ImageIcon, MapPin, Mic, Paperclip, SendHorizontal, Smile, Trash2, X } from "lucide-react";
import { preparePhoto } from "@/components/Photos";
import { api } from "@/lib/api";
import type { ChatMessage } from "@/lib/types";

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_FILES = 10;
const DOCUMENTS = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,audio/*";
const EMOJIS = "😀 😁 😂 😊 😍 😉 😎 🤔 😅 😢 😡 🙏 👍 👎 👌 👋 👏 💪 🤝 ❤️ 🎉 ✅ ❌ ⚠️ ⏰ 📍 📦 🔧 🔌 📺 💵 🙌".split(" ");
/** En lo que graba cada navegador; el servidor lo deja como lo recibe WhatsApp. */
const VOICE_TYPES = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"];

interface Draft {
  key: string;
  name: string;
  /** El archivo listo para enviar (data URL). */
  data: string;
  photo: boolean;
  audio: boolean;
}

const readFile = (file: Blob, name: string) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => (typeof r.result === "string" ? ok(r.result) : fail(new Error(`«${name}»: no se pudo leer.`)));
    r.onerror = () => fail(new Error(`«${name}»: no se pudo leer.`));
    r.readAsDataURL(file);
  });

async function toDraft(file: File): Promise<Draft> {
  const photo = file.type.startsWith("image/");
  if (!photo && file.size > MAX_BYTES) throw new Error(`«${file.name}» pesa demasiado (máximo 16 MB).`);
  return { key: crypto.randomUUID(), name: file.name, data: photo ? await preparePhoto(file) : await readFile(file, file.name), photo, audio: file.type.startsWith("audio/") };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Donde se escribe: texto, emojis, fotos, archivos y notas de voz. Se monta de nuevo en cada chat (`key`), así un
 * borrador, un archivo o una grabación nunca pasa al chat de otro cliente.
 */
export function Composer({
  conversationId,
  replyTo,
  replyName,
  onCancelReply,
  onSent,
  onError,
}: {
  conversationId: string;
  replyTo: ChatMessage | null;
  replyName: string;
  onCancelReply: () => void;
  onSent: () => Promise<unknown>;
  /** Muestra el error; null lo quita al volver a intentar. */
  onError: (e: unknown) => void;
}) {
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<"attach" | "emoji" | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const documents = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // Al salir del chat a mitad de una grabación, se apaga el micrófono y no se manda nada.
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // El campo crece con el texto, como en WhatsApp.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text, seconds]);
  useEffect(() => {
    if (replyTo) field.current?.focus();
  }, [replyTo]);

  const recording = seconds !== null;
  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => (s === null ? s : s + 1)), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const addFiles = useCallback(
    async (files: File[]) => {
      setMenu(null);
      const problems: string[] = [];
      for (const file of files.slice(0, MAX_FILES)) {
        try {
          const draft = await toDraft(file);
          if (!alive.current) return;
          setDrafts((prev) => (prev.length < MAX_FILES ? [...prev, draft] : prev));
        } catch (e) {
          problems.push(e instanceof Error ? e.message : "No se pudo leer el archivo");
        }
      }
      if (files.length > MAX_FILES) problems.push(`Se pueden mandar hasta ${MAX_FILES} archivos a la vez.`);
      if (alive.current && problems.length) onError(new Error(problems.join(" ")));
    },
    [onError],
  );
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    void addFiles(files);
  };

  // Arrastrar archivos a la ventana (computador). Sin esto, el navegador los abriría y se saldría del portal.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      void addFiles(Array.from(e.dataTransfer!.files));
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [addFiles]);

  const post = (path: string, body: object) => api(`/conversations/${conversationId}/${path}`, { method: "POST", body: JSON.stringify(body) });

  async function send() {
    const body = text.trim();
    if (busy || (!body && !drafts.length)) return;
    setBusy(true);
    setMenu(null);
    onError(null);
    let pendingText = body;
    let reply = replyTo?.id;
    try {
      // El texto acompaña al primer archivo; un audio no lleva texto, así que ahí va aparte.
      if (pendingText && (!drafts.length || drafts[0].audio)) {
        await post("messages", { text: pendingText, replyToId: reply });
        pendingText = "";
        reply = undefined;
        if (alive.current) setText("");
      }
      for (const d of drafts) {
        await post("files", { fileBase64: d.data, fileName: d.name, caption: pendingText || undefined, replyToId: reply });
        pendingText = "";
        reply = undefined;
        // Lo que ya salió se quita: si el siguiente falla, reintentar no lo manda dos veces.
        if (alive.current) {
          setText("");
          setDrafts((prev) => prev.filter((x) => x.key !== d.key));
        }
      }
      onCancelReply();
    } catch (e) {
      if (alive.current) onError(e);
    } finally {
      await onSent();
      if (alive.current) setBusy(false);
    }
  }

  /** La ubicación del local: le llega al cliente como mapa en WhatsApp. Lo que haya escrito se queda en el campo. */
  async function sendLocation() {
    if (busy) return;
    setMenu(null);
    setBusy(true);
    onError(null);
    try {
      await post("location", { replyToId: replyTo?.id });
      onCancelReply();
    } catch (e) {
      if (alive.current) onError(e);
    } finally {
      await onSent();
      if (alive.current) setBusy(false);
    }
  }

  async function startRecording() {
    setMenu(null);
    onError(null);
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") return onError(new Error("Este navegador no deja grabar notas de voz."));
    const mimeType = VOICE_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    if (!mimeType) return onError(new Error("Este navegador no deja grabar notas de voz."));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      recorder.current = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
      recorder.current.start();
      setSeconds(0);
    } catch {
      onError(new Error("No se pudo usar el micrófono. Dale permiso al portal en el navegador e inténtalo de nuevo."));
    }
  }

  async function stopRecording(discard: boolean) {
    const r = recorder.current;
    recorder.current = null;
    setSeconds(null);
    if (!r) return;
    const blob = await new Promise<Blob>((ok) => {
      r.ondataavailable = (e) => ok(e.data);
      r.stop();
    });
    r.stream.getTracks().forEach((t) => t.stop());
    if (discard || !alive.current) return;
    setBusy(true);
    try {
      await post("files", { fileBase64: await readFile(blob, "Nota de voz"), voice: true, replyToId: replyTo?.id });
      onCancelReply();
    } catch (e) {
      if (alive.current) onError(e);
    } finally {
      await onSent();
      if (alive.current) setBusy(false);
    }
  }

  function insert(emoji: string) {
    const el = field.current;
    const at = el?.selectionStart ?? text.length;
    setText(text.slice(0, at) + emoji + text.slice(el?.selectionEnd ?? at));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + emoji.length, at + emoji.length);
    });
  }

  if (recording) {
    return (
      <div className="composer recording">
        <button className="attach" onClick={() => void stopRecording(true)} aria-label="Borrar la grabación"><Trash2 size={20} /></button>
        <p role="status"><span className="rec-dot" aria-hidden /> Grabando <b className="num">{clock(seconds)}</b></p>
        <button className="send" onClick={() => void stopRecording(false)} aria-label="Enviar la nota de voz"><SendHorizontal size={18} /></button>
      </div>
    );
  }

  const empty = !text.trim() && !drafts.length;
  return (
    <div className="compose-area">
      {menu === "attach" && (
        <div className="attach-menu">
          <button onClick={() => gallery.current?.click()}><ImageIcon size={22} aria-hidden /> Fotos y videos</button>
          <button onClick={() => camera.current?.click()}><Camera size={22} aria-hidden /> Cámara</button>
          <button onClick={() => documents.current?.click()}><FileText size={22} aria-hidden /> Documento</button>
          <button onClick={() => void sendLocation()}><MapPin size={22} aria-hidden /> Ubicación del local</button>
        </div>
      )}
      {menu === "emoji" && (
        <div className="emoji-menu">
          {EMOJIS.map((e) => <button key={e} onClick={() => insert(e)} aria-label={`Emoji ${e}`}>{e}</button>)}
        </div>
      )}
      {replyTo && (
        <div className="reply-draft">
          <div className="quote">
            <b>{replyName}</b>
            <span>{replyTo.preview}</span>
          </div>
          <button className="iconbtn" onClick={onCancelReply} aria-label="No responder a ese mensaje"><X size={18} /></button>
        </div>
      )}
      {drafts.length > 0 && (
        <div className="drafts" aria-label="Archivos listos para enviar">
          {drafts.map((d) => (
            <div key={d.key} className="draft">
              {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local */}
              {d.photo ? <img src={d.data} alt={d.name} /> : <span className="doc"><FileText size={22} aria-hidden /><small>{d.name}</small></span>}
              <button onClick={() => setDrafts((prev) => prev.filter((x) => x.key !== d.key))} disabled={busy} aria-label={`Quitar ${d.name}`}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="composer">
        <button className="attach" onClick={() => setMenu(menu === "attach" ? null : "attach")} disabled={busy} aria-expanded={menu === "attach"} aria-label="Agregar fotos o archivos"><Paperclip size={20} /></button>
        <button className="attach only-mouse" onClick={() => setMenu(menu === "emoji" ? null : "emoji")} disabled={busy} aria-expanded={menu === "emoji"} aria-label="Emojis"><Smile size={20} /></button>
        <input ref={gallery} type="file" accept="image/*,video/mp4,video/3gpp" multiple hidden onChange={pick} aria-label="Elegir fotos y videos" />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} aria-label="Tomar una foto" />
        <input ref={documents} type="file" accept={DOCUMENTS} multiple hidden onChange={pick} aria-label="Elegir documentos" />
        <textarea
          ref={field}
          value={text}
          rows={1}
          maxLength={drafts.length ? 1024 : 4000}
          placeholder={drafts.length ? "Agrega un texto (opcional)" : "Escribe un mensaje"}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files);
            if (!files.length) return;
            e.preventDefault();
            void addFiles(files);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(min-width: 1024px)").matches) {
              e.preventDefault();
              void send();
            }
          }}
        />
        {empty ? (
          <button className="send" onClick={() => void startRecording()} disabled={busy} aria-label="Grabar una nota de voz"><Mic size={20} /></button>
        ) : (
          <button className="send" onClick={() => void send()} disabled={busy} aria-label="Enviar"><SendHorizontal size={18} /></button>
        )}
      </div>
    </div>
  );
}
