import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, CirclePlay, LockKeyhole, ShieldCheck, Users } from "lucide-react";
import { TranslatedText } from "@/components/ui/translated-text";
import { Preloader } from "@/components/layout/preloader";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { PolicySpecimen } from "@/components/landing/policy-specimen";
import { VaultDial } from "@/components/landing/vault-dial";
import s from "./landing.module.css";

export const metadata: Metadata = {
  other: {
    "strix-verification": "strix-verify-e65394d994f5ad2fd2226a27ed9bdaa3",
  },
};

const trust = [
  { label: "Private by default", detail: "Choose which files to share", icon: LockKeyhole },
  { label: "Your choice", detail: "Pick a recipient for each file", icon: Users },
  { label: "Verified access", detail: "Verifiers review each request", icon: ShieldCheck },
];

const questions = [
  { question: "Does choosing a recipient change my will or insurance policy?", answer: "No. Your choices here control access to files in DigitalEstate. They don’t transfer ownership, update a will or change a beneficiary on an insurance policy. For advice about your estate, speak with a qualified professional in your jurisdiction." },
  { question: "Can a beneficiary see my files while the vault is sealed?", answer: "They can see their assigned records. File contents stay sealed until the request is approved, the waiting period ends, and a grant is issued." },
  { question: "What happens if I miss a check-in?", answer: "Missing a check-in alone won’t release files. Your grace period starts according to your settings. If it ends without a check-in, your trusted verifiers are notified and can review an access request." },
  { question: "Can I stop an access request?", answer: "You can cancel it before files are released. Your activity history records the decision." },
];

function CreateVault() {
  return <Link className={s.primary + " de-filled"} href="/register"><TranslatedText name="createYourVault" /> <ArrowUpRight size={18} aria-hidden /></Link>;
}

export default function LandingPage() {
  return (
    <>
      <Preloader />
      <a className={s.skip} href="#main"><TranslatedText name="landingSkip" /></a>
      <PublicHeader defaultDark showSkip={false} className={s.masthead} fullWidth />
      <main id="main" className={s.main}>
        <div className={s.opening}>
          <section className={s.hero}>
            <div className={s.heroCopy}>
              <div className={s.kicker}><TranslatedText name="vaultIntro" /> · Demo</div>
              <h1><TranslatedText name="protectWhatMatters" /> <span className={s.heroAccent}><TranslatedText name="passItOn" /></span></h1>
              <p><TranslatedText name="homeDescription" /></p>
              <div className={s.actions}>
                <CreateVault />
                <a className={s.secondary} href="#example"><CirclePlay size={19} aria-hidden /><TranslatedText name="seeHowAccessWorks" /></a>
              </div>
              <div className={s.signIn}><TranslatedText name="alreadyHaveVault" /> <Link href="/login" aria-label="Sign in to your vault"><TranslatedText name="signIn" /></Link></div>
            </div>
          </section>
          <div className={s.memory}>
            <Image src="/brand/meadow.webp" alt="Family photograph of a grandfather and child walking hand in hand at sunset" width={1536} height={1024} loading="eager" unoptimized />
          </div>
          <section id="example" className={s.example} aria-labelledby="family-story">
            <div>
              <div className={s.kicker}>The Vance family example</div>
              <h2 id="family-story"><TranslatedText name="exampleTitle" /></h2>
              <p>In this fictional example, Eleanor saved a copy of her life insurance policy for Marcus. Follow his request to open the file.</p>
              <PolicySpecimen />
              <p className={s.scope}>Sharing a copy doesn’t change who receives the insurance payout.</p>
            </div>
          </section>
          <ul aria-label="Vault safeguards" className={s.trust}>
            {trust.map(({ label, detail, icon: Icon }) => (
              <li key={label}>
                <Icon aria-hidden size={26} strokeWidth={1.4} />
                <div><strong>{label}</strong><span>{detail}</span></div>
              </li>
            ))}
          </ul>
        </div>
        <section className={s.archive} aria-labelledby="archive-title">
          <div className={s.stationery} aria-hidden />
          <div>
            <div className={s.kicker}>Inside your vault</div>
            <h2 id="archive-title">What would you want them <em>to find?</em></h2>
            <Link href="/how-it-works">How the vault works <ArrowUpRight size={18} aria-hidden /></Link>
            <ol>
              <li><h3>The paperwork</h3><p>A copy of the policy, the name of the insurer and a note about where you keep the original.</p></li>
              <li><h3>The little details</h3><p>The dog’s evening routine, where to find the appliance manuals, or which plants need water on Sundays.</p></li>
              <li><h3>A few words from you</h3><p>A letter to your child about a favourite summer, with the story behind a photograph they’ve seen a hundred times.</p></li>
            </ol>
          </div>
        </section>
        <section id="access-preview" className={s.chapters} aria-labelledby="plan-heading">
          <Suspense><VaultDial /></Suspense>
        </section>
        <section className={s.questions} aria-labelledby="landing-questions">
          <div><div className={s.kicker}>Before you begin</div><h2 id="landing-questions">Common questions</h2></div>
          <div className={s.questionList}>
            {questions.map(({ question, answer }) => <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>)}
          </div>
        </section>
        <section className={s.start}>
          <h2><TranslatedText name="startWithOneDocument" /></h2>
          <p>Try the private demo with a fictional document. Choose who can open it and when.</p>
          <CreateVault />
        </section>
      </main>
      <PublicFooter fullWidth />
    </>
  );
}
