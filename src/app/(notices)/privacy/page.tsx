import Link from "next/link";

export const metadata = { title: "Privacy notice" };

export default function Privacy() {
  return (
    <>
      <h1>Privacy notice</h1>
      <p>This notice covers the private DigitalEstate college demonstration. Use fictional data and a test email you control. The student running your session manages the demo. Ask them about the setup before registering.</p>
      <h2>What the demo uses</h2>
      <p><strong>Registration.</strong> Your display name, email, optional vault name and login credentials are used to create and authenticate your account. Your declarations, notice version and registration time are recorded for accountability. The age check is self-declared. We don’t ask for your date of birth or ID.</p>
      <p><strong>Vault activity.</strong> The demo stores uploaded files, notes, file descriptions, recipient and verifier details, invitations, access decisions, check-ins and notifications to simulate controlled sharing. Use only invented records, even when a screen asks for a policy or deed.</p>
      <p><strong>Security.</strong> Session identifiers, IP addresses, request times and action logs help maintain sessions, limit abuse and investigate problems. Cookies and browser storage remember sign-in, theme, language and accessibility settings. This demo does not load optional page analytics.</p>
      <h2>Who may receive information</h2>
      <p>Participants may see assigned record details and review information. Approved recipients may obtain copies through the release workflow. We cannot recall copies they have saved. The project operator can administer the environment and review logs.</p>
      <p>Depending on the setup, the project uses local storage or Supabase for accounts and records. A configured host and email provider may process requests, addresses and messages. Don’t assume all processing occurs in India.</p>
      <h2>Retention and your choices</h2>
      <p>There is no automatic end-of-session deletion. Data can remain until the operator removes it or resets the environment. Logs and backups may persist separately. Ask the organiser about cleanup before joining.</p>
      <p>You can decline by leaving registration. To ask for access, correction, erasure, withdrawal of consent, account closure or a review of a complaint, <Link href="/contact">contact the organiser</Link>. Requests are handled manually. Withdrawing consent may mean your account can no longer operate.</p>
    </>
  );
}
