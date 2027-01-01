import "@fontsource-variable/dm-sans";
import "@fontsource-variable/nunito";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { VisitAnalytics } from "./visit-analytics.tsx";

export const metadata: Metadata = {
  metadataBase: new URL("https://airtight.fyi"), // The preview image and the address for search engines need a full URL.
  title: "Airtight",
  description: "Write one rule. See where it breaks.",
  twitter: { card: "summary_large_image" },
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
