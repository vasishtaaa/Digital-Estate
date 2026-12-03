import React from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";

export const metadata = { title: "Security & Privacy" };

const CONTROLS = [
  {
    title: "AES-256-GCM & HKDF Keys",
    body: "Uploaded files and legacy messages are encrypted using Node.js aes-256-gcm with a unique 12-byte random IV per item and per-context subkeys derived via HKDF-SHA256 from a server-side master key stored outside the database.",
  },
  {
    title: "Trust Model & Limitations",
    body: "DigitalEstate decrypts authorized files on the server to enforce time-limited grants, file validation, and browser previews. Therefore the server runtime is trusted during authorized release, and revoking a grant after download blocks future downloads rather than erasing local copies already saved by a recipient.",
  },
  {
    title: "Access Control & Isolation",
    body: "Every API route enforces session authentication, role membership, and active per-asset grants server-side. Beneficiaries cannot guess asset IDs to bypass isolation, verifiers cannot browse vault contents, and administrators cannot decrypt private user documents.",
  },
  {
    title: "Upload & Injection Hardening",
    body: "Uploads are checked against an extension allowlist, MIME mapping, 20 MB cap, and binary magic-byte file signatures. Executable and HTML/SVG uploads are blocked, and safe previews are served with sandboxed CSP and nosniff headers.",
  },
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main className="flex-1 mx-auto max-w-4xl px-4 sm:px-6 py-16 space-y-10">
        <div className="space-y-3 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-500">
            Security &amp; Threat Model
          </p>
          <h1 className="font-editorial text-4xl tracking-tight">
            Cryptographic controls, isolation rules, and documented boundaries
          </h1>
          <p className="text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Every security mechanism and its operational trust boundaries are documented
            plainly below.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
          {CONTROLS.map((c) => (
            <section key={c.title} className="space-y-2">
              <h2 className="text-base font-semibold">{c.title}</h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {c.body}
              </p>
            </section>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
