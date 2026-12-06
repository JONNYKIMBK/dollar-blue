export default function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{
        padding: "0 16px",
        color: "#d1d5db",
      }}
    >
      <div
        style={{
          minHeight: 480,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 24,
        }}
      >
        Cargando cotizaciones…
      </div>
      <div
        style={{
          height: 400,
          minHeight: 400,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        Cargando gráfico histórico…
      </div>
    </div>
  );
}
