import React from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";

export const metadata = { title: "Security & Privacy" };

const CONTROLS = [
  {
    title: "Envelope Encryption (DEK + Master KEK)",
    body: "Each uploaded file and legacy message is encrypted with a unique random 256-bit Data Encryption Key (DEK) and unique 12-byte AES-256-GCM nonce. Each DEK is wrapped by a context-derived Key Encryption Key (KEK) from the server master key kept in environment/KMS-style configuration.",
  },
  {
    title: "Default-Deny Access & Signed URLs",
    body: "Every API route enforces session authentication, role membership, and active per-asset grants server-side on every request. Short-lived HMAC-SHA256 signed download URLs (5-minute TTL) bind downloads to a specific user, file, and mode.",
  },
  {
    title: "Hash-Chained Append-Only Audit Logs",
    body: "Security events are recorded in an append-only audit table protected by database triggers that block UPDATE and DELETE operations. Entries are SHA-256 hash-chained so tampering or deletion is detectable.",
  },
  {
    title: "Upload, Header & CSRF Hardening",
    body: "Uploads are validated by extension allowlist, MIME mapping, 20 MB size limit, and binary magic-byte signatures. Mutating endpoints enforce Zod input validation, sliding-window rate limits, SameSite=Lax cookies, Origin verification, and strict CSP/nosniff headers.",
  },
];

const STRIDE_ROWS = [
  {
    category: "Spoofing",
    threat: "Stolen credentials, session hijacking, or forged download links",
    mitigation:
      "scrypt password hashing, optional TOTP MFA, account lockout, HMAC-signed HTTP-only cookies, and 5-minute user-bound signed download URLs.",
  },
  {
    category: "Tampering",
    threat: "Modifying encrypted blobs, verification votes, or audit history",
    mitigation:
      "AES-256-GCM authentication tags on DEKs and files, SHA-256 checksums, transactional vote locks, and trigger-enforced hash-chained audit logs.",
  },
  {
    category: "Repudiation",
    threat: "Denying an emergency request, vote, cancellation, or file download",
    mitigation:
      "Append-only, hash-chained audit ledger recording actor, action, resource ID, timestamp, and outcome for all sensitive operations.",
  },
  {
    category: "Information Disclosure",
    threat: "Beneficiary reading unassigned assets or verifier browsing vault files",
    mitigation:
      "Default-deny per-asset authorization re-checked on every download, scoped Trust Graph filtering, and private storage buckets.",
  },
  {
    category: "Denial of Service",
    threat: "Brute-force login attempts or oversized file upload flooding",
    mitigation:
      "Sliding-window rate limiting on auth/upload/download endpoints, 20 MB per-file cap, and per-estate encrypted storage quotas.",
  },
  {
    category: "Elevation of Privilege",
    threat: "Self-approval by a beneficiary or premature release before waiting period",
    mitigation:
      "Pure server-side access engine blocking self-approval, duplicate votes, expired requests, and pre-waiting-period releases; admin role cannot decrypt user files.",
  },
];

const LIMITATIONS = [
  "Server-managed keys are NOT zero-knowledge: DigitalEstate unwraps per-file DEKs on the server to enforce time-limited grants, file validation, and browser previews. A compromise of the live application server or its master key environment variable could expose decrypted data.",
  "Post-download copy persistence: Revoking an access grant or beneficiary role immediately blocks future downloads and previews, but cannot delete files already downloaded to a recipient's device.",
  "No automatic legal or government document authentication: Trusted verifiers review uploaded evidence manually; DigitalEstate does not independently verify death certificates or medical records with external registries.",
  "Informational continuity, not a legal will: DigitalEstate organizes records and instructions and does not replace a legally executed will, trust, or probate process.",
  "In-memory rate limiting in local mode: Default rate-limit buckets are stored in process memory and reset on server restart unless backed by a shared store in multi-instance deployments.",
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <PublicHeader />
      <main className="flex-1 mx-auto max-w-4xl px-4 sm:px-6 py-16 space-y-12">
        <div className="space-y-3 border-b border-[var(--border)] pb-8">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-emerald-500">
            Security &amp; Threat Model
          </p>
          <h1 className="font-editorial text-4xl tracking-tight">
            Cryptographic controls, STRIDE threat model, and honest boundaries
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
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Threat Vector</th>
                  <th className="py-3 px-4">Mitigation</th>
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
