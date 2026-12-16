import { TranslatedText } from "@/components/ui/translated-text";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Clock, FileLock2, ListChecks, LockKeyhole, Users } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { PolicySpecimen } from "@/components/landing/policy-specimen";
import s from "./landing.module.css";

const trust = [
  { label: "AES-256-GCM encryption", icon: FileLock2 },
  { label: "Multi-person verification", icon: Users },
  { label: "Waiting period", icon: Clock },
  { label: "Audit history", icon: ListChecks },
];

const questions = [
  { question: "Can a beneficiary see my files while the vault is sealed?", answer: "They can see their assigned records. File contents stay sealed until the request is approved, the waiting period ends, and a grant is issued." },
  { question: "What happens if I miss a check-in?", answer: "Your grace period starts according to your settings. If it ends without a check-in, your trusted verifiers are notified and can review an access request." },
  { question: "Can I stop an access request?", answer: "You can cancel it before files are released. Your activity history records the decision." },
];

export default function LandingPage() {
  return (
    <>
      <a className={s.skip} href="#main"><TranslatedText name="landingSkip" /></a>
      <PublicHeader showSkip={false} />
      <div className={s.progress} aria-hidden="true" data-scroll-progress />
      <main id="main" className={s.main}>
        <section className={s.hero}>
          <div className={s.heroCopy}>
            <h1><TranslatedText name="protectWhatMatters" /> <span className={s.heroAccent}><TranslatedText name="passItOn" /></span></h1>
            <p><TranslatedText name="homeDescription" /></p>
            <div className={s.actions}>
              <Link className={s.primary} href="/register"><TranslatedText name="createYourVault" /> <ArrowUpRight size={18} aria-hidden /></Link>
              <a className={s.secondary} href="#example"><TranslatedText name="seeHowAccessWorks" /> <ArrowDown size={16} aria-hidden /></a>
            </div>
            <div className={s.signIn}><TranslatedText name="alreadyHaveVault" /> <Link href="/login" aria-label="Sign in to your vault"><TranslatedText name="signIn" /></Link></div>
          </div>
          <div className={s.accessBackdrop}>
            <figure className={s.envelope}>
              <div className={s.flap} aria-hidden="true" />
              <div className={`${s.letter} de-glass`}>
                <FileLock2 size={22} aria-hidden />
                <div><small>Life insurance policy</small><strong>A. Vance</strong></div>
              </div>
              <figcaption className={s.pocket}>
                <span><strong>Vance Family Archive</strong><small>Example estate</small></span>
                <span className={s.sealed}><LockKeyhole size={15} aria-hidden /> Sealed</span>
              </figcaption>
            </figure>
          </div>
        </section>
        <ul aria-label="Vault safeguards" className={s.trust}>
          {trust.map(({ label, icon: Icon }) => <li key={label}><Icon aria-hidden className="size-5 shrink-0 text-accent" />{label}</li>)}
        </ul>
        <section className={s.chapters} aria-labelledby="plan-heading">
          <div className={s.chapterHeading}>
            <h2 id="plan-heading"><TranslatedText name="chapterTitle" /></h2>
          </div>
          <ul className={s.steps}>
            <li><FileLock2 aria-hidden /><h3><TranslatedText name="chapterOne" /></h3><p>Start with the policy, deed, or instructions someone would need to find first.</p></li>
            <li><Users aria-hidden /><h3><TranslatedText name="chapterTwo" /></h3><p>Assign each record to a beneficiary and invite trusted people to verify access requests.</p></li>
            <li><Clock aria-hidden /><h3><TranslatedText name="chapterThree" /></h3><p>Choose your check-in schedule, the approvals required, and how long a release must wait.</p></li>
          </ul>
        </section>
        <section id="example" className={`${s.example} de-glass`}>
          <div className={s.intro}>
            <h2><TranslatedText name="exampleTitle" /></h2>
            <p>Follow one family’s example. Select a stage to see when a spouse can open a life insurance policy and what stays private for a sibling.</p>
          </div>
          <PolicySpecimen />
        </section>
        <section className={s.questions} aria-labelledby="landing-questions">
          <h2 id="landing-questions">Common questions</h2>
          <div className={s.questionList}>
            {questions.map(({ question, answer }) => <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>)}
          </div>
        </section>
        <section className={s.start}>
          <h2><TranslatedText name="startWithOneDocument" /></h2>
          <Link className={s.primary} href="/register"><TranslatedText name="createYourVault" /> <ArrowUpRight size={18} aria-hidden /></Link>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
