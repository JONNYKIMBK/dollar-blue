"use client";

import LinkedInIcon from "@mui/icons-material/LinkedIn";
import GitHubIcon from "@mui/icons-material/GitHub";
import BusinessCenterIcon from "@mui/icons-material/BusinessCenter";
import { Box } from "@mui/material";
import Link from "next/link";

const iconSx = {
  marginRight: 3,
  fontSize: 40,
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
        justifyContent: { xs: "space-evenly", sm: "center" },
      }}
    >
      {links.map(({ label, route, icon }) => (
        <Link
          key={label}
          href={route}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          style={{ color: "inherit" }}
        >
          {icon}
        </Link>
      ))}
    </Box>
  );
}
