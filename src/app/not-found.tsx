import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto grid min-h-svh max-w-xl content-center gap-5 px-6">
      <p className="font-mono text-sm text-[var(--text-secondary)]">DigitalEstate / 404</p>
      <h1 className="font-editorial text-5xl">Page not found</h1>
      <p>Check the address or return home to find your vault.</p>
      <Link className="w-fit py-3 font-semibold underline underline-offset-4" href="/">Return home</Link>
    </main>
  );
}
