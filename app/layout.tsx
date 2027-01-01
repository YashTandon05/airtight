import "@fontsource-variable/dm-sans";
import "@fontsource-variable/nunito";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { VisitAnalytics } from "./visit-analytics.tsx";

export const metadata: Metadata = {
  title: "Airtight",
  description: "Write one rule. See where it breaks.",
  robots: { index: false, follow: false }, // Only people with the link should find it until the wider beta.
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        {process.env.VERCEL_ENV === "production" && <VisitAnalytics />}
      </body>
    </html>
  );
}
