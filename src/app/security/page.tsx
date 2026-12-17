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
    <div className="min-h-screen flex flex-col bg-bg">
      <PublicHeader />
      <main id="main" className="w-full flex-1 space-y-10 px-(--gutter) py-12">
        <div className="space-y-3 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-accent">
            Security &amp; Threat Model
          </p>
          <h1 className="font-editorial text-[clamp(2.25rem,4vw,4.6rem)] leading-tight tracking-tight">
            <TranslatedText name="securityHeading" />
          </h1>
          <p className="text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Every security mechanism and its operational trust boundaries are documented
            plainly below.
          </p>
        </div>

        <EditorialContents sections={CONTROLS.map(({ title }, index) => ({ id: `control-${index}`, title }))}>
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">DigitalEstate security controls</caption>
            <thead className="border-b border-line text-ink-muted">
              <tr><th scope="col" className="py-2 pr-3">Control</th><th scope="col" className="py-2">What it does and where it applies</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {CONTROLS.map((control, index) => (
                <tr key={control.title} id={`control-${index}`} className="scroll-mt-24 align-top">
                  <th scope="row" className="w-[34%] py-4 pr-3"><h2 className="text-sm font-semibold sm:text-base">{control.title}</h2></th>
                  <td className="py-4 text-ink-muted"><p>{control.body}</p><p className="mt-2 font-medium text-ink">{control.area}</p></td>
                </tr>
              ))}
            </tbody>
          </table>
        </EditorialContents>

        <section aria-labelledby="stride-heading" className="space-y-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-accent">
              Threat Analysis
            </p>
            <h2 id="stride-heading" className="mt-1 text-xl font-semibold">STRIDE Threat Model</h2>
          </div>
          <div
            role="group"
            aria-label="STRIDE Threat Model table"
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-line bg-surface focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-ink-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3">Threat vector</th>
                  <th scope="col" className="px-4 py-3">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {STRIDE_ROWS.map((row) => (
                  <tr key={row.category}>
                    <th scope="row" className="whitespace-nowrap px-4 py-3 align-top font-semibold text-accent">
                      {row.category}
                    </th>
                    <td className="px-4 py-3 align-top">{row.threat}</td>
                    <td className="px-4 py-3 align-top text-ink-muted">{row.mitigation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="limitations-heading" className="space-y-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-brass">
              Trust Boundaries
            </p>
            <h2 id="limitations-heading" className="mt-1 text-xl font-semibold">Honest Limitations</h2>
          </div>
          <ul className="list-disc space-y-3 rounded-xl border border-line bg-surface p-5 pl-9 text-sm leading-relaxed text-ink-muted">
            {LIMITATIONS.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
