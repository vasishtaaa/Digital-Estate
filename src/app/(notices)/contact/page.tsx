export const metadata = { title: "Contact and grievances" };

export default function Contact() {
  const operator = process.env.DEMO_OPERATOR_NAME?.trim();
  const address = process.env.DEMO_OPERATOR_ADDRESS?.trim();
  const officer = process.env.DEMO_GRIEVANCE_OFFICER?.trim();
  const email = process.env.DEMO_CONTACT_EMAIL?.trim();
  const reachable = email && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);

  return (
    <>
      <h1>Contact &amp; grievances</h1>
      <p>The student organising your private demonstration handles privacy requests, complaints and account closure.</p>
      {operator && <p>Project operator · {operator}</p>}
      {address && <p>Business address · {address}</p>}
      {officer && <p>Grievance officer · {officer}</p>}
      <h2>How to make a request</h2>
      {reachable ? <p>Email <a href={`mailto:${email}`}>{email}</a> or speak to the organiser directly.</p> :
        <p>Speak to the organiser at your college session or reply privately to the person who gave you access. No public support mailbox has been configured. If you cannot reach the organiser, don’t register or enter any data.</p>}
      <p>Give your test account email and say what you need, such as “I withdraw consent and want my demo account deleted.” Ask for confirmation. The organiser may need to verify account control before making changes.</p>
      <p>Never send passwords, recovery codes, identity documents or vault contents. For a suspected disclosure, share only the time and a short description of what happened.</p>
    </>
  );
}
