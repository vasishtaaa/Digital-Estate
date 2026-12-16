import React from "react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";

export const metadata = { title: "Security & Privacy" };

const STRIDE_ROWS = [
  {
    category: "Spoofing",
    threat: "Stolen credentials, session hijacking, or forged download links",
    mitigation:
      "scrypt password hashing, optional TOTP MFA, account lockout, and HMAC-signed HTTP-only session cookies. HMAC-SHA256 download tokens are bound to a user, file, and mode and expire after 5 minutes.",
  },
  {
    category: "Tampering",
    threat: "Modifying encrypted blobs, verification votes, or audit history",
    mitigation:
      "Files and legacy messages use unique 256-bit DEKs with AES-256-GCM; SHA-256 checksums and transactional vote locks help detect or prevent unauthorized changes.",
  },
  {
    category: "Repudiation",
    threat: "Denying an emergency request, vote, cancellation, or file download",
    mitigation:
      "An append-only audit ledger records actor, action, resource, timestamp, and outcome. Database triggers prevent updates and deletion; SHA-256 hash chaining makes tampering detectable.",
  },
  {
    category: "Information Disclosure",
    threat: "Beneficiary reading unassigned assets or verifier browsing vault files",
    mitigation:
      "Server-side checks require the active role and per-asset grant for each access; scoped Trust Graph filtering and private storage buckets further limit exposure.",
  },
  {
    category: "Denial of Service",
    threat: "Brute-force login attempts or oversized file upload flooding",
    mitigation:
      "Sliding-window rate limits, a 20 MB per-file upload cap, and per-estate encrypted storage quotas constrain resource abuse.",
  },
  {
    category: "Elevation of Privilege",
    threat: "Self-approval by a beneficiary or premature release before waiting period",
    mitigation:
      "The server-side access engine rejects self-approval, duplicate votes, expired requests, and premature releases. Admin roles cannot decrypt user files.",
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
            STRIDE threat model and honest boundaries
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
