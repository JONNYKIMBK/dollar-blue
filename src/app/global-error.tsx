"use client";

import { useEffect } from "react";

interface GlobalErrorProps {
  error: unknown;
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="es-AR" style={{ colorScheme: "dark" }}>
      <head>
        <title>Error - Dólar Blue</title>
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          backgroundColor: "#212121",
          color: "#ffffff",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: 480,
          }}
        >
          <div
            role="alert"
            style={{
              padding: 32,
              borderRadius: 12,
              border: "1px solid rgba(255, 255, 255, 0.14)",
              backgroundColor: "rgba(255, 255, 255, 0.03)",
              textAlign: "center",
            }}
          >
          <h1
            style={{
              margin: "0 0 12px",
              fontSize: "1.5rem",
              fontWeight: 600,
              lineHeight: 1.3,
            }}
          >
            Ocurrió un error crítico
          </h1>
          <p
            style={{
              margin: "0 0 24px",
              color: "#d1d5db",
              fontSize: "1rem",
              lineHeight: 1.5,
            }}
          >
            La aplicación encontró un problema al renderizar. Intentá recargar
            la vista.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              backgroundColor: "#6ea8fe",
              color: "#111827",
              border: "none",
              borderRadius: 6,
              padding: "10px 20px",
              fontSize: "0.95rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reintentar
          </button>
          </div>
        </main>
      </body>
    </html>
  );
}
