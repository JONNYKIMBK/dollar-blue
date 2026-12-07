import { type CryptoExchangeId, formatArtDate } from "@/lib/currency";

export type ShareCardMethod = "web_share" | "clipboard" | "download";

export type ShareCardResult =
  | { ok: true; method: ShareCardMethod }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; error: string };

export interface ShareCardNavigatorLike {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  clipboard?: {
    write?: (items: ClipboardItem[]) => Promise<void>;
  };
}

export interface ShareCardDocumentLike {
  createElement: (tag: "a") => {
    href: string;
    download: string;
    rel: string;
    style: { display: string };
    click: () => void;
    remove: () => void;
  };
  body?: {
    appendChild: (node: unknown) => unknown;
  } | null;
}

export interface ShareCardUrlLike {
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
}

export interface ShareCardClientDeps {
  fetchImpl?: typeof fetch;
  navigatorImpl?: ShareCardNavigatorLike;
  ClipboardItemCtor?: typeof ClipboardItem;
  FileCtor?: typeof File;
  documentImpl?: ShareCardDocumentLike;
  urlImpl?: ShareCardUrlLike;
  shareUrl?: string;
  exchange?: CryptoExchangeId;
  now?: () => Date;
  scheduleRevoke?: (callback: () => void) => void;
}

export function buildShareCardEndpoint(exchange?: CryptoExchangeId): string {
  if (!exchange) {
    return "/api/share-card";
  }
  return `/api/share-card?exchange=${encodeURIComponent(exchange)}`;
}

export function buildShareCardFilename(date: Date = new Date()): string {
  return `dollar-blue-${formatArtDate(date)}.png`;
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  return error instanceof Error && error.name === "AbortError";
}

function toPngBlob(blob: Blob): Blob {
  if (blob.type === "image/png") {
    return blob;
  }
  return new Blob([blob], { type: "image/png" });
}

export async function shareQuoteCard(
  deps: ShareCardClientDeps = {}
): Promise<ShareCardResult> {
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const navigatorImpl =
    deps.navigatorImpl ??
    (typeof navigator !== "undefined" ? navigator : undefined);
  const ClipboardItemCtor =
    deps.ClipboardItemCtor ??
    (typeof ClipboardItem !== "undefined" ? ClipboardItem : undefined);
  const FileCtor =
    deps.FileCtor ?? (typeof File !== "undefined" ? File : undefined);
  const documentImpl =
    deps.documentImpl ??
    (typeof document !== "undefined"
      ? (document as unknown as ShareCardDocumentLike)
      : undefined);
  const urlImpl =
    deps.urlImpl ?? (typeof URL !== "undefined" ? URL : undefined);
  const shareUrl =
    deps.shareUrl ??
    (typeof window !== "undefined"
      ? window.location.origin
      : "https://dollar-blue.vercel.app");
  const now = deps.now ?? (() => new Date());
  const scheduleRevoke =
    deps.scheduleRevoke ??
    ((callback: () => void) => {
      setTimeout(callback, 1000);
    });

  let pngBlob: Blob;
  try {
    const signal =
      typeof AbortSignal !== "undefined" &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(10_000)
        : undefined;
    const endpoint = buildShareCardEndpoint(deps.exchange);
    const response = await fetchImpl(
      endpoint,
      signal ? { signal } : undefined
    );
    if (!response.ok) {
      return {
        ok: false,
        cancelled: false,
        error: "No se pudo generar la imagen.",
      };
    }
    const rawBlob = await response.blob();
    pngBlob = toPngBlob(rawBlob);
  } catch {
    return {
      ok: false,
      cancelled: false,
      error: "No se pudo descargar la imagen.",
    };
  }

  const filename = buildShareCardFilename(now());

  if (
    typeof FileCtor === "function" &&
    typeof navigatorImpl?.canShare === "function" &&
    typeof navigatorImpl?.share === "function"
  ) {
    try {
      const file = new FileCtor([pngBlob], filename, { type: "image/png" });
      const fullShareData: ShareData = {
        files: [file],
        title: "Cotización del dólar hoy",
        text: "Cotizaciones del dólar en Argentina",
        url: shareUrl,
      };
      const fileOnlyShareData: ShareData = { files: [file] };
      const sharePayload = navigatorImpl.canShare(fullShareData)
        ? fullShareData
        : navigatorImpl.canShare(fileOnlyShareData)
          ? fileOnlyShareData
          : null;

      if (sharePayload) {
        await navigatorImpl.share(sharePayload);
        return { ok: true, method: "web_share" };
      }
    } catch (error) {
      if (isAbortError(error)) {
        return { ok: false, cancelled: true };
      }
    }
  }

  if (
    typeof ClipboardItemCtor === "function" &&
    typeof navigatorImpl?.clipboard?.write === "function"
  ) {
    try {
      const item = new ClipboardItemCtor({ "image/png": pngBlob });
      await navigatorImpl.clipboard.write([item]);
      return { ok: true, method: "clipboard" };
    } catch {
      void 0;
    }
  }

  if (
    documentImpl &&
    urlImpl &&
    typeof urlImpl.createObjectURL === "function" &&
    typeof urlImpl.revokeObjectURL === "function"
  ) {
    const objectUrl = urlImpl.createObjectURL(pngBlob);
    try {
      const anchor = documentImpl.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.rel = "noopener";
      anchor.style.display = "none";
      documentImpl.body?.appendChild(anchor);
      anchor.click();
      anchor.remove();
      scheduleRevoke(() => urlImpl.revokeObjectURL(objectUrl));
      return { ok: true, method: "download" };
    } catch {
      urlImpl.revokeObjectURL(objectUrl);
    }
  }

  return {
    ok: false,
    cancelled: false,
    error: "Tu navegador no permite compartir ni descargar la imagen.",
  };
}
