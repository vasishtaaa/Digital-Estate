"use client";

import Link from "next/link";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto grid min-h-[70svh] max-w-xl content-center gap-5 px-6">
      <h1 className="font-editorial text-4xl">This page couldn’t load</h1>
      <p>Check your connection and try opening the page again.</p>
      <div className="flex items-center gap-6">
        <button onClick={retry} className="rounded bg-[var(--text-primary)] px-5 py-3 text-[var(--bg)]">Try again</button>
        <Link href="/" className="underline underline-offset-4">Return home</Link>
      </div>
    </main>
  );
}
