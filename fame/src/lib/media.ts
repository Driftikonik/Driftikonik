// Medien: auswählen, prüfen, verkleinern, Vorschaubild erzeugen, hochladen (mit Fortschritt).
// Kosten sparen: Fotos werden auf 1080 px Breite verkleinert (JPEG), Vorschaubilder auf 540 px.
import * as Crypto from "expo-crypto";
import { File as FsFile } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { createVideoPlayer } from "expo-video";
import { Platform } from "react-native";
import { errText } from "./errors";
import { mb } from "./format";
import { sb, serverConfig } from "./supabase";

export const LIMITS = {
  videoMaxMs: 60_000,
  videoMinMs: 1_000,
  maxBytes: 50 * 1024 * 1024,
  photoWidth: 1080,
  thumbWidth: 540,
  avatarSize: 400,
};

const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/3gpp"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type Src = { uri: string; blob?: Blob };

export type Picked = Src & {
  kind: "video" | "foto";
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
};

const isWeb = Platform.OS === "web";

function guessMime(uri: string, kind: "video" | "foto", given?: string | null): string {
  if (given && (VIDEO_TYPES.includes(given) || IMAGE_TYPES.includes(given))) return given;
  const ext = uri.split("?")[0].split(".").pop()?.toLowerCase();
  if (kind === "video") return ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : ext === "3gp" ? "video/3gpp" : "video/mp4";
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}

// Web: Länge und Größe eines Videos aus der Datei lesen
function webVideoMeta(url: string): Promise<{ durationMs: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => resolve({ durationMs: Math.round(v.duration * 1000), width: v.videoWidth, height: v.videoHeight });
    v.onerror = () => reject(new Error("Das Video konnte nicht gelesen werden. Ist die Datei beschädigt?"));
    v.src = url;
  });
}

// Galerie öffnen. Gibt null zurück, wenn der Nutzer abbricht.
export async function pickMedia(kind: "video" | "foto", opts: { square?: boolean } = {}): Promise<Picked | null> {
  if (!isWeb) {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error("Ohne Zugriff auf deine Fotos und Videos kann nichts hochgeladen werden. Du kannst den Zugriff in den Handy-Einstellungen erlauben.");
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: kind === "video" ? ["videos"] : ["images"],
    allowsMultipleSelection: false,
    allowsEditing: !!opts.square,
    aspect: opts.square ? [1, 1] : undefined,
    quality: 1,
    exif: false,
  });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  const mime = guessMime(a.uri, kind, a.mimeType);
  let size = a.fileSize ?? a.file?.size ?? 0;
  let durationMs = a.duration ?? null;
  let width = a.width || null;
  let height = a.height || null;
  if (!size && !isWeb) {
    try {
      size = new FsFile(a.uri).size ?? 0;
    } catch {
      size = 0;
    }
  }
  if (kind === "video" && isWeb) {
    const meta = await webVideoMeta(a.uri);
    durationMs = meta.durationMs;
    width = meta.width || width;
    height = meta.height || height;
  }
  return { kind, uri: a.uri, blob: a.file ?? undefined, mime, size, width, height, durationMs };
}

// Prüft die Datei vor dem Hochladen und gibt eine verständliche Meldung zurück (oder null)
export function checkMedia(p: Picked): string | null {
  const allowed = p.kind === "video" ? VIDEO_TYPES : IMAGE_TYPES;
  if (!allowed.includes(p.mime)) {
    return p.kind === "video" ? "Dieses Videoformat wird nicht unterstützt. Erlaubt sind MP4, MOV, WebM und 3GP." : "Dieses Bildformat wird nicht unterstützt. Erlaubt sind JPG, PNG und WebP.";
  }
  if (p.kind === "video") {
    if (p.durationMs == null) return "Die Länge des Videos konnte nicht gelesen werden. Bitte wähle ein anderes Video.";
    if (p.durationMs > LIMITS.videoMaxMs) return `Das Video ist ${Math.round(p.durationMs / 1000)} Sekunden lang. Erlaubt sind höchstens 60 Sekunden. Bitte kürze es in deiner Galerie-App.`;
    if (p.durationMs < LIMITS.videoMinMs) return "Das Video ist zu kurz (mindestens 1 Sekunde).";
    if (p.size > LIMITS.maxBytes) return `Das Video ist ${mb(p.size)} groß. Erlaubt sind höchstens 50 MB. Tipp: in 720p oder 1080p mit 30 Bildern/Sekunde aufnehmen oder kürzen.`;
  }
  return null;
}

async function toSrc(uri: string): Promise<Src> {
  if (!isWeb) return { uri };
  const blob = await (await fetch(uri)).blob();
  return { uri, blob };
}

// Foto verkleinern und als JPEG speichern
export async function compressPhoto(p: Src, width = LIMITS.photoWidth, square = false): Promise<Src & { width: number; height: number }> {
  const ctx = ImageManipulator.manipulate(p.uri);
  const ref0 = await ctx.renderAsync();
  const w0 = ref0.width;
  const h0 = ref0.height;
  let ctx2 = ImageManipulator.manipulate(p.uri);
  if (square) {
    const side = Math.min(w0, h0);
    ctx2 = ctx2.crop({ originX: Math.floor((w0 - side) / 2), originY: Math.floor((h0 - side) / 2), width: side, height: side });
    if (side > width) ctx2 = ctx2.resize({ width, height: width });
  } else if (w0 > width) {
    ctx2 = ctx2.resize({ width });
  }
  const ref = await ctx2.renderAsync();
  const out = await ref.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
  const src = await toSrc(out.uri);
  return { ...src, width: out.width, height: out.height };
}

// Vorschaubild aus dem Video (bei Sekunde 1 oder in der Mitte bei kurzen Videos)
export async function videoThumb(p: Picked): Promise<Src> {
  const at = Math.min(1, (p.durationMs ?? 2000) / 2000);
  if (isWeb) {
    const blob = await new Promise<Blob>((resolve, reject) => {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.crossOrigin = "anonymous";
      v.onloadeddata = () => {
        v.currentTime = at;
      };
      v.onseeked = () => {
        const scale = Math.min(1, LIMITS.thumbWidth / (v.videoWidth || LIMITS.thumbWidth));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round((v.videoWidth || 540) * scale));
        c.height = Math.max(1, Math.round((v.videoHeight || 960) * scale));
        c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("Vorschaubild fehlgeschlagen."))), "image/jpeg", 0.75);
      };
      v.onerror = () => reject(new Error("Aus diesem Video konnte kein Vorschaubild erstellt werden."));
      v.src = p.uri;
    });
    return { uri: URL.createObjectURL(blob), blob };
  }
  const player = createVideoPlayer({ uri: p.uri });
  try {
    const [thumb] = await player.generateThumbnailsAsync([at], { maxWidth: LIMITS.thumbWidth, maxHeight: 1280 });
    const ref = await ImageManipulator.manipulate(thumb).renderAsync();
    const out = await ref.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
    return { uri: out.uri };
  } catch {
    throw new Error("Aus diesem Video konnte kein Vorschaubild erstellt werden. Bitte versuche ein anderes Video.");
  } finally {
    player.release();
  }
}

// Prüfsumme der Datei (Doppel-Uploads erkennen; der Server prüft zusätzlich selbst)
export async function fileHash(p: Src): Promise<string> {
  try {
    if (isWeb && p.blob && globalThis.crypto?.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", await p.blob.arrayBuffer());
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    if (!isWeb) {
      const info = new FsFile(p.uri).info({ md5: true });
      if (info.md5) return info.md5.toLowerCase();
    }
  } catch {
    // unten: Ersatzwert
  }
  return "x" + Crypto.randomUUID().replace(/-/g, "");
}

export function newPath(userId: string, ext: string) {
  return `${userId}/${Crypto.randomUUID()}.${ext}`;
}

export function extFor(mime: string) {
  return (
    {
      "video/mp4": "mp4",
      "video/quicktime": "mov",
      "video/webm": "webm",
      "video/3gpp": "3gp",
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    } as Record<string, string>
  )[mime] ?? "bin";
}

// Datei in den Speicher laden (Supabase Storage) – mit Fortschritt und Abbrechen
export async function uploadFile(opts: {
  bucket: "medien" | "avatare";
  path: string;
  src: Src;
  mime: string;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Bitte melde dich erneut an.");
  const cfg = serverConfig();
  const url = `${cfg.url}/storage/v1/object/${opts.bucket}/${opts.path.split("/").map(encodeURIComponent).join("/")}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    apikey: cfg.key,
    "Content-Type": opts.mime,
    "x-upsert": "false",
    // Dateinamen sind zufällig und ändern sich nie → lange im CDN zwischenspeichern
    "cache-control": "max-age=31536000",
  };

  const fail = (status: number, body: string) => {
    let msg = body;
    try {
      const j = JSON.parse(body);
      msg = j.message || j.error || body;
    } catch {
      // Text bleibt
    }
    if (status === 413) msg = "exceeded the maximum allowed size";
    return new Error(errText(msg || `Fehler ${status}`));
  };

  if (isWeb) {
    const blob = opts.src.blob ?? (await (await fetch(opts.src.uri)).blob());
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => e.lengthComputable && opts.onProgress?.(e.loaded / e.total);
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(fail(xhr.status, xhr.responseText)));
      xhr.onerror = () => reject(new Error(errText("network request failed")));
      xhr.onabort = () => reject(new Error("Abgebrochen."));
      opts.signal?.addEventListener("abort", () => xhr.abort());
      xhr.send(blob);
    });
    opts.onProgress?.(1);
    return;
  }

  const { UploadType } = await import("expo-file-system");
  let res;
  try {
    res = await new FsFile(opts.src.uri).upload(url, {
      httpMethod: "POST",
      uploadType: UploadType.BINARY_CONTENT,
      headers,
      onProgress: ({ bytesSent, totalBytes }) => totalBytes > 0 && opts.onProgress?.(bytesSent / totalBytes),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted) throw new Error("Abgebrochen.");
    throw new Error(errText(e));
  }
  if (res.status < 200 || res.status >= 300) throw fail(res.status, res.body);
  opts.onProgress?.(1);
}
