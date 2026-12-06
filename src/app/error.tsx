"use client";

import { Box, Button, Typography } from "@mui/material";
import { useEffect } from "react";
import { SURFACE_COLORS } from "@/lib/layout";
import Links from "./components/links/links";

interface ErrorPageProps {
  error: unknown;
  reset: () => void;
}

function getErrorDigest(error: unknown): string | null {
  if (
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.length > 0
  ) {
    return error.digest;
  }
  return null;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = getErrorDigest(error);

  return (
    <Box
      component="main"
      sx={{
        minHeight: "60vh",
        px: 2,
        py: 6,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
      }}
    >
      <Links />
      <Box
        role="alert"
        sx={{
          width: "100%",
          maxWidth: 480,
          p: 4,
          borderRadius: 3,
          border: `1px solid ${SURFACE_COLORS.border}`,
          backgroundColor: SURFACE_COLORS.cardBg,
          textAlign: "center",
        }}
      >
        <Typography variant="h5" component="h1" sx={{ fontWeight: 600, mb: 1.5 }}>
          Ocurrió un error inesperado
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
          No pudimos cargar las cotizaciones en este momento. Podés reintentar
          ahora.
        </Typography>
        {digest ? (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: "block", mb: 2.5 }}
          >
            Referencia: {digest}
          </Typography>
        ) : null}
        <Button variant="contained" onClick={() => reset()}>
          Reintentar
        </Button>
      </Box>
    </Box>
  );
}
