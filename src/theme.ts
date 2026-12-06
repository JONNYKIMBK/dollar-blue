"use client";

import { createTheme } from "@mui/material/styles";
import { SURFACE_COLORS } from "@/lib/layout";

const theme = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: SURFACE_COLORS.pageBg,
      paper: SURFACE_COLORS.cardBg,
    },
    text: {
      primary: "#ffffff",
      secondary: "#c8ced8",
    },
    primary: {
      main: "#6ea8fe",
    },
    error: {
      main: "#ff6b6b",
    },
  },
  typography: {
    fontFamily: "var(--font-inter), sans-serif",
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          borderRadius: 8,
          fontWeight: 600,
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          color: "#d1d5db",
          borderColor: "rgba(255, 255, 255, 0.16)",
          fontWeight: 500,
          "&:hover": {
            backgroundColor: "rgba(255, 255, 255, 0.06)",
          },
          "&.Mui-selected": {
            color: "#ffffff",
            backgroundColor: "rgba(110, 168, 254, 0.2)",
            borderColor: "rgba(110, 168, 254, 0.55)",
            fontWeight: 600,
            "&:hover": {
              backgroundColor: "rgba(110, 168, 254, 0.28)",
            },
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        notchedOutline: {
          borderColor: "rgba(255, 255, 255, 0.24)",
        },
        root: {
          borderRadius: 8,
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(255, 255, 255, 0.45)",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "#6ea8fe",
          },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: "#d1d5db",
          "&.Mui-focused": {
            color: "#6ea8fe",
          },
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        icon: {
          color: "#ffffff",
        },
      },
    },
  },
});

export default theme;
