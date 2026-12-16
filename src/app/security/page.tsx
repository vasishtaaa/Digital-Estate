import { TranslatedText } from "@/components/ui/translated-text";
import React from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { EditorialContents } from "@/components/layout/editorial-contents";

export const metadata = { title: "Security & Privacy" };

const CONTROLS = [
  {
    title: "AES-256-GCM & HKDF Keys",
    area: "Vault and legacy messages",
    body: "Uploaded files and legacy messages are encrypted using Node.js aes-256-gcm with a unique 12-byte random IV per item and per-context subkeys derived via HKDF-SHA256 from a server-side master key stored outside the database.",
  },
  {
    title: "Trust Model & Limitations",
    area: "File previews and releases",
    body: "DigitalEstate decrypts authorized files on the server to enforce time-limited grants, file validation, and browser previews. Therefore the server runtime is trusted during authorized release, and revoking a grant after download blocks future downloads rather than erasing local copies already saved by a recipient.",
  },
  {
    title: "Access Control & Isolation",
    area: "People, verifiers, and access requests",
    body: "Every API route enforces session authentication, role membership, and active per-asset grants server-side. Beneficiaries cannot guess asset IDs to bypass isolation, verifiers cannot browse vault contents, and administrators cannot decrypt private user documents.",
  },
  {
    title: "Upload & Injection Hardening",
    area: "Uploads and downloads",
    body: "Uploads are checked against an extension allowlist, MIME mapping, 20 MB cap, and binary magic-byte file signatures. Executable and HTML/SVG uploads are blocked, and safe previews are served with sandboxed CSP and nosniff headers.",
  },
];

const STRIDE_ROWS = [
  {
    category: "Spoofing",
    threat: "An attacker attempts to impersonate a user or verifier.",
    mitigation: "Session authentication, role checks, and active per-asset grants are enforced server-side.",
  },
  {
    category: "Tampering",
    threat: "Uploaded or stored content is modified without authorization.",
    mitigation: "Mutating requests use schema validation and Origin checks, while authenticated downloads enforce access control.",
  },
  {
    category: "Repudiation",
    threat: "A user denies performing a sensitive action.",
    mitigation: "Relevant security events are restricted by authenticated server-side access and recorded where audit logging is enabled.",
  },
  {
    category: "Information disclosure",
    threat: "Private files or access details are exposed.",
    mitigation: "Encrypted storage, isolated asset routes, least-privilege grants, and restrictive file response headers limit disclosure.",
  },
  {
    category: "Denial of service",
    threat: "Malformed uploads or excessive requests exhaust service resources.",
    mitigation: "A 20 MB upload cap, file validation, and server-side request controls reduce abuse.",
  },
  {
    category: "Elevation of privilege",
    threat: "A beneficiary or verifier attempts to gain unauthorized roles or data access.",
    mitigation: "API routes verify both the session role and the active grant for the requested asset.",
  },
];

const LIMITATIONS = [
  "Revoking a grant prevents future downloads but cannot erase a file already copied to a recipient's device.",
  "The server runtime can access files while decrypting and serving authorized releases.",
  "Administrators can operate the service but must not be able to use it to decrypt private user documents.",
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen flex flex-col bg-(--bg)">
      <PublicHeader />
      <main className="flex-1 mx-auto max-w-4xl px-4 sm:px-6 py-16 space-y-12">
        <div className="space-y-3 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-500">
            Security &amp; Threat Model
          </p>
          <h1 className="font-editorial text-4xl tracking-tight">
            <TranslatedText name="securityHeading" />
          </h1>
          <p className="text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Files are checked against extension, MIME, and magic-byte rules before upload.
            Mutating requests use schema validation and Origin checks; file responses use
            restrictive CSP and nosniff headers.
          </p>
        </div>

        <section className="space-y-4 border-t border-[var(--border)] pt-10">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-500">
              Threat Analysis
            </p>
            <h2 className="text-xl font-semibold mt-1">STRIDE Threat Model</h2>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-secondary)] font-mono uppercase">
                  <th scope="col" className="py-3 px-4">Category</th>
                  <th scope="col" className="py-3 px-4">Threat Vector</th>
                  <th scope="col" className="py-3 px-4">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {STRIDE_ROWS.map((row) => (
                  <tr key={row.category}>
                    <td className="py-3 px-4 font-semibold text-emerald-400 whitespace-nowrap align-top">
                      {row.category}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-primary)] align-top">
                      {row.threat}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)] leading-relaxed align-top">
                      {row.mitigation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-4 border-t border-[var(--border)] pt-10">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-amber-400">
              Trust Boundaries
            </p>
            <h2 className="text-xl font-semibold mt-1">Honest Limitations</h2>
          </div>
          <ul className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--text-secondary)] leading-relaxed list-disc pl-9">
            {LIMITATIONS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
