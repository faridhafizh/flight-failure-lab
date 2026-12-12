import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "FLIGHT FAILURE LAB - 3D Crash Scenarios",
  description:
    "Interactive 3D aircraft failure visualizer: 10 scenarios with a procedural airliner, deterministic flight model, post-processing and a scrubbable timeline.",
};

export const viewport: Viewport = {
  themeColor: "#04070d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
