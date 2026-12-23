import Link from "next/link";

export const metadata = { title: "Demo terms" };

export default function Terms() {
  return (
    <>
      <h1>Demo terms</h1>
      <p>DigitalEstate is a free, private college demonstration for adults aged 18 or older who can enter an agreement in India. These limits apply to owners, recipients and verifiers. There are no purchases, subscriptions or renewals.</p>
      <h2>Use test records only</h2>
      <p>Use a test email you control, a fictional display name and invented files. Only invite adult participants who have agreed to take part. Never enter government IDs, real financial or medical records, passwords for other services, recovery codes or information about children.</p>
      <p>Only use material you have permission to share. Keep your sign-in details private and use only the accounts and functions you’re authorised to access.</p>
      <h2>What the simulation does</h2>
      <p>The demo lets you assign files and simulate check-ins, review and release. A missed check-in doesn’t establish death or incapacity. Giving someone access to a copy doesn’t change a will, insurance nomination, title or legal authority.</p>
      <p>Keep originals elsewhere. The project may be reset or discontinued and cannot be relied on for emergency delivery, long-term storage or estate planning. Consult a qualified professional for advice.</p>
      <h2>Leaving the demo</h2>
      <p>You can stop using the project at any time. Read the <Link href="/privacy">privacy notice</Link> and <Link href="/contact">request account closure or raise a concern</Link>. These terms don’t limit rights available under applicable law.</p>
    </>
  );
}
