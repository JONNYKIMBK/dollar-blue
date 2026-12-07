import { DASHBOARD_MAX_WIDTH, SURFACE_COLORS } from "@/lib/layout";
import Links from "./links/links";

export default function DashboardSkeleton() {
  return (
    <div
      style={{
        maxWidth: DASHBOARD_MAX_WIDTH,
        margin: "0 auto",
        padding: "20px 16px 32px",
        color: "#c8ced8",
      }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: "1.5rem", fontWeight: 600, color: "#ffffff" }}>
          Cotización del dólar
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            aria-hidden="true"
            style={{
              minWidth: 112,
              height: 36,
              borderRadius: 8,
              border: `1px solid ${SURFACE_COLORS.border}`,
              backgroundColor: SURFACE_COLORS.subtleBg,
            }}
          />
          <Links />
        </div>
      </header>
      <div role="status" aria-live="polite" aria-busy="true">
        <div
          style={{
            minHeight: 360,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 20,
            backgroundColor: SURFACE_COLORS.cardBg,
            border: `1px solid ${SURFACE_COLORS.border}`,
            borderRadius: 12,
          }}
        >
          Cargando cotizaciones…
        </div>
        <div
          style={{
            height: 360,
            minHeight: 360,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: SURFACE_COLORS.cardBg,
            border: `1px solid ${SURFACE_COLORS.border}`,
            borderRadius: 12,
          }}
        >
          Cargando gráfico histórico…
        </div>
      </div>
    </div>
  );
}
