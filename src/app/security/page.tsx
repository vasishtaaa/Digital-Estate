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

export default function SecurityPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-(--gutter) py-12">
        <div className="space-y-3 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-accent">
            Security &amp; Threat Model
          </p>
          <h1 className="font-editorial text-4xl tracking-tight">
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
      </main>
      <PublicFooter />
    </div>
  );
}
