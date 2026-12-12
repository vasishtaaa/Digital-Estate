"use client";

import styles from "./global-error.module.css";

export default function GlobalError() {
  return (
    <html lang="en"><body>
      <title>Page unavailable | DigitalEstate</title>
      <main id="main" className={styles.page}>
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
