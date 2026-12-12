import Link from "next/link";
import { Clock, FileLock2, ListChecks, Users } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { PolicySpecimen } from "@/components/landing/policy-specimen";
import { Stepper } from "@/components/ui/stepper";
import s from "./landing.module.css";

const trust = [
  { label: "AES-256-GCM encryption", icon: FileLock2 },
  { label: "Multi-person verification", icon: Users },
  { label: "Waiting period", icon: Clock },
  { label: "Audit history", icon: ListChecks },
];

const stages = ["Active", "Check-in missed", "Grace period", "Verification", "Waiting period", "Access released"];

const questions = [
  { question: "Can a beneficiary see my files while the vault is sealed?", answer: "They can see their assigned records. File contents stay sealed until the request is approved, the waiting period ends, and a grant is issued." },
  { question: "What happens if I miss a check-in?", answer: "Your grace period starts according to your settings. If it ends without a check-in, your trusted verifiers are notified and can review an access request." },
  { question: "Can I stop an access request?", answer: "You can cancel it before files are released. Your activity history records the decision." },
];

export default function LandingPage() {
  return (
    <div className={s.page}>
      <a className={s.skip} href="#main">Skip to content</a>
      <PublicHeader showSkip={false} />
      <main id="main" className={s.main}>
        <section className={s.hero}>
          <div>
            <h1>A place for the papers your family <em>will need.</em></h1>
            <p>Keep insurance policies, property records and personal instructions in one private vault. Choose who can open each file when the time comes.</p>
            <div className={s.actions}>
              <Link className={s.primary} href="/register">Create your vault</Link>
              <Link className={s.signIn} href="/login" aria-label="Sign in to your vault">Sign in</Link>
              <a className={s.secondary} href="#example">See how access works</a>
            </div>
          </div>
          <figure className={s.archive} aria-label="Illustration of a family archive containing a life insurance policy">
            <div className={s.folderBack} aria-hidden="true" />
            <div className={s.sheet} aria-hidden="true">
              <small>Family records</small><strong>Life insurance</strong><i>Policy schedule</i>
              <hr /><span>Policy holder</span><b>A. Vance</b>
            </div>
            <div className={s.folder} aria-hidden="true"><small>Private collection</small><strong>Family archive</strong><div className={s.seal}>DE</div></div>
          </figure>
        </section>
        <ul aria-label="Vault safeguards" className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-line py-5 text-sm font-medium text-ink-muted lg:grid-cols-4">
          {trust.map(({ label, icon: Icon }) => <li key={label} className="flex items-center gap-2"><Icon aria-hidden className="size-5 shrink-0 text-accent" />{label}</li>)}
        </ul>
        <section className={s.chapters} aria-labelledby="plan-heading">
          <div className={s.chapterHeading}>
            <h2 id="plan-heading">From your filing cabinet to the right hands.</h2>
          </div>
          <ol className={s.steps}>
            <li><h3>Gather the essentials</h3><p>Start with the policy, deed or set of instructions someone would need to find first.</p></li>
            <li><h3>Name the people</h3><p>Choose a beneficiary for each record. Invite trusted verifiers to review an emergency request.</p></li>
            <li><h3>Set the conditions</h3><p>A missed check-in starts a review. Approvals and a waiting period come before access.</p></li>
          </ol>
        </section>
        <section id="example" className={s.example}>
          <div className={s.intro}>
            <h2>Who gets the policy?</h2>
            <p>Follow one family’s example. Select a stage to see when a spouse can open a life insurance policy and what stays private for a sibling.</p>
          </div>
          <PolicySpecimen />
        </section>
        <section className={s.example} aria-labelledby="release-stages">
          <h2 id="release-stages" className="font-serif text-3xl">How a release works</h2>
          <p className="mb-3 mt-2 max-w-[68ch] text-ink-muted">Here’s the path from a routine safety check-in to a time-limited release.</p>
          <Stepper aria-label="Example release stages" steps={stages.map((label) => ({ id: label, label }))} current={0} />
        </section>
        <section className={s.example} aria-labelledby="landing-questions">
          <h2 id="landing-questions" className="font-serif text-3xl">Common questions</h2>
          <div className="mt-4 max-w-[68ch] divide-y divide-line border-y border-line">
            {questions.map(({ question, answer }) => <details key={question} className="py-3">
              <summary className="min-h-8 cursor-pointer font-medium text-ink">{question}</summary>
              <p className="pb-2 text-ink-muted">{answer}</p>
            </details>)}
          </div>
        </section>
        <section className={s.start}>
          <h2>Start with one document.</h2>
          <Link className={s.primary} href="/register">Create your vault</Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
