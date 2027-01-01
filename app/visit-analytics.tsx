"use client";

import { Analytics } from "@vercel/analytics/next";

export function VisitAnalytics() {
  return (
    <Analytics beforeSend={(event) => {
      // The game has one page. A shared result's identifier belongs only in the browser.
      const url = new URL(event.url);
      if (event.type !== "pageview" || url.pathname !== "/") return null;
      return { ...event, url: url.origin + "/" };
    }} />
  );
}
