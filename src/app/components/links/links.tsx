"use client";

import LinkedInIcon from "@mui/icons-material/LinkedIn";
import GitHubIcon from "@mui/icons-material/GitHub";
import BusinessCenterIcon from "@mui/icons-material/BusinessCenter";
import { Box } from "@mui/material";
import Link from "next/link";

const iconSx = {
  fontSize: 40,
  display: "block",
};

const linkSx = {
  color: "inherit",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 1,
  padding: 0.5,
  transition: "color 150ms ease, transform 150ms ease",
  "&:hover": {
    color: "#6ea8fe",
    transform: "translateY(-1px)",
  },
  "&:focus-visible": {
    outline: "2px solid #6ea8fe",
    outlineOffset: "4px",
  },
  "@media (prefers-reduced-motion: reduce)": {
    transition: "none",
    "&:hover": {
      transform: "none",
    },
  },
};

const links = [
  {
    label: "LinkedIn",
    route: "https://www.linkedin.com/in/jonathan-kim-bk/",
    icon: <LinkedInIcon sx={iconSx} aria-hidden="true" />,
  },
  {
    label: "Portfolio",
    route: "https://jonathan-kim-portfolio.vercel.app",
    icon: <BusinessCenterIcon sx={iconSx} aria-hidden="true" />,
  },
  {
    label: "GitHub",
    route: "https://github.com/JONNYKIMBK/dollar-blue",
    icon: <GitHubIcon sx={iconSx} aria-hidden="true" />,
  },
];

export default function Links() {
  return (
    <Box
      component="nav"
      aria-label="Enlaces externos"
      sx={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        gap: { xs: 3, sm: 4 },
        py: 1,
      }}
    >
      {links.map(({ label, route, icon }) => (
        <Box
          key={label}
          component={Link}
          href={route}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          sx={linkSx}
        >
          {icon}
        </Box>
      ))}
    </Box>
  );
}
