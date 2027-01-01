"use client";

import { useEffect, useState } from "react";

// It runs without React, because this is for when React never starts: a file got lost, or the browser is too old to read one.
const showLater = `addEventListener("load", function () {
  setTimeout(function () {
    var notice = document.getElementById("loading-problem");
    if (notice) notice.hidden = false;
  }, 3000);
});`;

/** Explains buttons that don't respond. It leaves the page as soon as they do. */
export function LoadingProblem() {
  const [started, setStarted] = useState(false);
  useEffect(() => setStarted(true), []);
  if (started) return null;
  return (
    <>
      <noscript><p className="notice">Airtight needs JavaScript. Turn it on in your browser’s settings to play.</p></noscript>
      <p className="notice" id="loading-problem" hidden>Airtight didn’t finish loading. Refresh to try again, or update your browser.</p>
      <script id="show-loading-problem" dangerouslySetInnerHTML={{ __html: showLater }} />
    </>
  );
}
