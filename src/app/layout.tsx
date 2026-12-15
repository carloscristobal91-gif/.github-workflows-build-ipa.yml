import type { Metadata, Viewport } from "next";
import FirewallBoot from "@/components/FirewallBoot";
import "./globals.css";

export const metadata: Metadata = {
  title: "IG Agent Studio",
  description: "Agente autónomo de crecimiento en Instagram: guiones, outliers, auditorías y plan semanal.",
  manifest: "/manifest.json",
  applicationName: "IG Agent Studio",
  appleWebApp: { capable: true, title: "IG Agent", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b0b12",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body><FirewallBoot />{children}</body>
    </html>
  );
}
