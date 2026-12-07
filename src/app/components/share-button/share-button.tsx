"use client";

import { track } from "@vercel/analytics";
import { useEffect, useRef, useState } from "react";
import type { CryptoExchangeId } from "@/lib/currency";
import { shareQuoteCard } from "@/lib/share-card-client";
import styles from "./share-button.module.css";

type ShareStatus =
  | "idle"
  | "loading"
  | "shared"
  | "copied"
  | "downloaded"
  | "error";

const STATUS_LABELS: Record<ShareStatus, string> = {
  idle: "Compartir",
  loading: "Generando…",
  shared: "Compartida",
  copied: "Copiada",
  downloaded: "Descargada",
  error: "Reintentar",
};

const STATUS_ARIA_LABELS: Record<ShareStatus, string> = {
  idle: "Compartir cotizaciones como imagen PNG",
  loading: "Generando… imagen de cotizaciones PNG",
  shared: "Compartida, compartir cotizaciones como imagen PNG",
  copied: "Copiada, compartir cotizaciones como imagen PNG",
  downloaded: "Descargada, compartir cotizaciones como imagen PNG",
  error: "Reintentar compartir cotizaciones como imagen PNG",
};

const FEEDBACK_RESET_MS = 2600;

interface ShareButtonProps {
  exchange?: CryptoExchangeId;
}

export default function ShareButton({ exchange }: ShareButtonProps) {
  const [status, setStatus] = useState<ShareStatus>("idle");
  const [announcement, setAnnouncement] = useState("");
  const mountedRef = useRef(true);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (resetTimerRef.current !== null) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleReset = () => {
    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setStatus("idle");
      }
      resetTimerRef.current = null;
    }, FEEDBACK_RESET_MS);
  };

  const handleShare = async () => {
    if (status === "loading") {
      return;
    }

    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setStatus("loading");
    setAnnouncement("Generando imagen de cotizaciones…");

    const result = await shareQuoteCard({ exchange });

    if (result.ok) {
      track(
        "share_card",
        exchange ? { method: result.method, exchange } : { method: result.method }
      );
      if (!mountedRef.current) {
        return;
      }
      if (result.method === "web_share") {
        setStatus("shared");
        setAnnouncement("Imagen de cotizaciones compartida.");
      } else if (result.method === "clipboard") {
        setStatus("copied");
        setAnnouncement("Imagen de cotizaciones copiada al portapapeles.");
      } else {
        setStatus("downloaded");
        setAnnouncement("Imagen de cotizaciones descargada en formato PNG.");
      }
      scheduleReset();
      return;
    }

    if (!mountedRef.current) {
      return;
    }

    if (result.cancelled) {
      setStatus("idle");
      setAnnouncement("");
      return;
    }

    setStatus("error");
    setAnnouncement(result.error);
    scheduleReset();
  };

  const isSuccess =
    status === "shared" || status === "copied" || status === "downloaded";
  const buttonClassName = [
    styles.button,
    isSuccess ? styles.success : "",
    status === "error" ? styles.error : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        onClick={handleShare}
        disabled={status === "loading"}
        aria-busy={status === "loading"}
        aria-label={STATUS_ARIA_LABELS[status]}
        className={buttonClassName}
      >
        {isSuccess ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={styles.icon}
          >
            <path d="M20 6L9 17l-5-5" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={styles.icon}
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
        )}
        <span>{STATUS_LABELS[status]}</span>
      </button>
      <span role="status" aria-live="polite" className={styles.srOnly}>
        {announcement}
      </span>
    </div>
  );
}
