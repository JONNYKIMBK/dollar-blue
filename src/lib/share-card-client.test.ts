import { describe, expect, it, vi } from "vitest";
import {
  buildShareCardEndpoint,
  buildShareCardFilename,
  shareQuoteCard,
} from "@/lib/share-card-client";

function createPngResponse(): Response {
  return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
    status: 200,
    headers: { "Content-Type": "image/png" },
  });
}

class FakeClipboardItem {
  readonly items: Record<string, Blob>;

  constructor(items: Record<string, Blob>) {
    this.items = items;
  }
}

describe("buildShareCardFilename", () => {
  it("formats filename using Argentina timezone date", () => {
    const utcAfterMidnight = new Date("2026-03-11T01:30:00.000Z");
    expect(buildShareCardFilename(utcAfterMidnight)).toBe(
      "dollar-blue-2026-03-10.png"
    );
  });
});

describe("buildShareCardEndpoint", () => {
  it("appends exchange query param only when provided", () => {
    expect(buildShareCardEndpoint()).toBe("/api/share-card");
    expect(buildShareCardEndpoint("belo")).toBe("/api/share-card?exchange=belo");
  });
});

describe("shareQuoteCard", () => {
  it("uses native Web Share API when file sharing is supported", async () => {
    const shareMock = vi.fn(async () => {});
    const canShareMock = vi.fn(() => true);
    const clipboardWriteMock = vi.fn(async () => {});

    const result = await shareQuoteCard({
      fetchImpl: vi.fn(async () => createPngResponse()),
      navigatorImpl: {
        canShare: canShareMock,
        share: shareMock,
        clipboard: { write: clipboardWriteMock },
      },
      ClipboardItemCtor: FakeClipboardItem as unknown as typeof ClipboardItem,
      shareUrl: "https://dollar-blue.vercel.app",
      now: () => new Date("2026-03-10T15:00:00-03:00"),
    });

    expect(result).toEqual({ ok: true, method: "web_share" });
    expect(canShareMock).toHaveBeenCalledTimes(1);
    expect(shareMock).toHaveBeenCalledWith({
      files: [expect.any(File)],
      title: "Cotización del dólar hoy",
      text: "Cotizaciones del dólar en Argentina",
      url: "https://dollar-blue.vercel.app",
    });
    expect(clipboardWriteMock).not.toHaveBeenCalled();
  });

  it("falls back to file-only Web Share payload when combining files with url is rejected", async () => {
    const shareMock = vi.fn(async () => {});
    const fetchMock = vi.fn<typeof fetch>(async () => createPngResponse());
    const canShareMock = vi.fn(
      (data: ShareData) => Boolean(data.files?.length) && !data.url
    );

    const result = await shareQuoteCard({
      fetchImpl: fetchMock,
      navigatorImpl: {
        canShare: canShareMock,
        share: shareMock,
      },
      shareUrl: "https://dollar-blue.vercel.app",
    });

    expect(result).toEqual({ ok: true, method: "web_share" });
    expect(canShareMock).toHaveBeenCalledTimes(2);
    expect(shareMock).toHaveBeenCalledWith({
      files: [expect.any(File)],
    });
    const fetchInit = fetchMock.mock.calls[0]?.[1];
    expect(fetchInit?.signal).toBeInstanceOf(AbortSignal);
  });

  it("requests /api/share-card with the selected exchange query parameter", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => createPngResponse());

    const result = await shareQuoteCard({
      fetchImpl: fetchMock,
      exchange: "belo",
      navigatorImpl: {
        canShare: () => false,
        clipboard: { write: vi.fn(async () => {}) },
      },
      ClipboardItemCtor: FakeClipboardItem as unknown as typeof ClipboardItem,
    });

    expect(result).toEqual({ ok: true, method: "clipboard" });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/share-card?exchange=belo");
  });

  it("stops cleanly without fallback when the user cancels Web Share", async () => {
    const clipboardWriteMock = vi.fn(async () => {});

    const result = await shareQuoteCard({
      fetchImpl: vi.fn(async () => createPngResponse()),
      navigatorImpl: {
        canShare: () => true,
        share: vi.fn(async () => {
          throw new DOMException("Share cancelled", "AbortError");
        }),
        clipboard: { write: clipboardWriteMock },
      },
      ClipboardItemCtor: FakeClipboardItem as unknown as typeof ClipboardItem,
    });

    expect(result).toEqual({ ok: false, cancelled: true });
    expect(clipboardWriteMock).not.toHaveBeenCalled();
  });

  it("copies PNG to clipboard on desktop when Web Share file sharing is unavailable", async () => {
    const clipboardWriteMock = vi.fn(async () => {});

    const result = await shareQuoteCard({
      fetchImpl: vi.fn(async () => createPngResponse()),
      navigatorImpl: {
        canShare: () => false,
        clipboard: { write: clipboardWriteMock },
      },
      ClipboardItemCtor: FakeClipboardItem as unknown as typeof ClipboardItem,
    });

    expect(result).toEqual({ ok: true, method: "clipboard" });
    expect(clipboardWriteMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to direct PNG download when clipboard write fails", async () => {
    const clickMock = vi.fn();
    const removeMock = vi.fn();
    const appendChildMock = vi.fn();
    const anchor = {
      href: "",
      download: "",
      rel: "",
      style: { display: "" },
      click: clickMock,
      remove: removeMock,
    };
    const revokeMock = vi.fn();

    const result = await shareQuoteCard({
      fetchImpl: vi.fn(async () => createPngResponse()),
      navigatorImpl: {
        clipboard: {
          write: vi.fn(async () => {
            throw new Error("Permission denied");
          }),
        },
      },
      ClipboardItemCtor: FakeClipboardItem as unknown as typeof ClipboardItem,
      documentImpl: {
        createElement: () => anchor,
        body: { appendChild: appendChildMock },
      },
      urlImpl: {
        createObjectURL: () => "blob:share-card-1",
        revokeObjectURL: revokeMock,
      },
      now: () => new Date("2026-03-10T15:00:00-03:00"),
      scheduleRevoke: (cb) => cb(),
    });

    expect(result).toEqual({ ok: true, method: "download" });
    expect(anchor.href).toBe("blob:share-card-1");
    expect(anchor.download).toBe("dollar-blue-2026-03-10.png");
    expect(appendChildMock).toHaveBeenCalledWith(anchor);
    expect(clickMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(revokeMock).toHaveBeenCalledWith("blob:share-card-1");
  });

  it("returns an error result when /api/share-card responds with non-OK status", async () => {
    const result = await shareQuoteCard({
      fetchImpl: vi.fn(async () => new Response(null, { status: 502 })),
    });

    expect(result).toEqual({
      ok: false,
      cancelled: false,
      error: "No se pudo generar la imagen.",
    });
  });
});
