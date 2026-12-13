"use client";

export default function GlobalError() {
  return (
    <html lang="en"><body>
      <title>Page unavailable | DigitalEstate</title>
      <main style={{ maxWidth: "32rem", margin: "18vh auto", padding: "1.5rem", fontFamily: "system-ui" }}>
        <h1>DigitalEstate couldn’t open</h1>
        <p>Check your connection, then reload this page.</p>
        <button onClick={() => window.location.reload()}>Reload page</button>
        {/* A full navigation can recover when the root router has failed. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <p><a href="/">Return home</a></p>
      </main>
    </body></html>
  );
}
