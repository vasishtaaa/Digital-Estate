import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, CirclePlay, LockKeyhole, ShieldCheck, Users } from "lucide-react";
import { TranslatedText } from "@/components/ui/translated-text";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { PolicySpecimen } from "@/components/landing/policy-specimen";
import { VaultDial } from "@/components/landing/vault-dial";
import s from "./landing.module.css";

const trust = [
  { label: "Private by default", detail: "Files stay encrypted", icon: LockKeyhole },
  { label: "Your choice", detail: "Pick a recipient for each file", icon: Users },
  { label: "Verified access", detail: "Verifiers review each request", icon: ShieldCheck },
];

const questions = [
  { question: "Can a beneficiary see my files while the vault is sealed?", answer: "They can see their assigned records. File contents stay sealed until the request is approved, the waiting period ends, and a grant is issued." },
  { question: "What happens if I miss a check-in?", answer: "Your grace period starts according to your settings. If it ends without a check-in, your trusted verifiers are notified and can review an access request." },
  { question: "Can I stop an access request?", answer: "You can cancel it before files are released. Your activity history records the decision." },
];

function CreateVault() {
  return <Link className={s.primary + " de-filled"} href="/register"><TranslatedText name="createYourVault" /> <ArrowUpRight size={18} aria-hidden /></Link>;
}

export default function LandingPage() {
  return (
    <>
      <a className={s.skip} href="#main"><TranslatedText name="landingSkip" /></a>
      <PublicHeader showSkip={false} fullWidth />
      <div className={s.progress} aria-hidden="true" data-scroll-progress />
      <main id="main" className={s.main}>
        <section className={s.hero}>
          <div className={s.heroCopy}>
            <div className={s.kicker}><TranslatedText name="vaultIntro" /></div>
            <h1><TranslatedText name="protectWhatMatters" /> <span className={s.heroAccent}><TranslatedText name="passItOn" /></span></h1>
            <p><TranslatedText name="homeDescription" /></p>
            <div className={s.actions}>
              <CreateVault />
              <a className={s.secondary} href="#example"><CirclePlay size={19} aria-hidden /><TranslatedText name="seeHowAccessWorks" /></a>
            </div>
            <div className={s.signIn}><TranslatedText name="alreadyHaveVault" /> <Link href="/login" aria-label="Sign in to your vault"><TranslatedText name="signIn" /></Link></div>
          </div>
          <div className={s.art}>
            <Image src="/brand/black-seal.webp" alt="A family photograph tucked into a black envelope with a gold seal" fill preload unoptimized />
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
        <section id="example" className={s.example} aria-labelledby="family-story">
          <div className={s.memory}>
            <Image src="/brand/vance-album.webp" alt="A grandfather and child walking hand in hand at sunset" fill unoptimized />
          </div>
          <div>
            <div className={s.kicker}>The Vance family example</div>
            <h2 id="family-story"><TranslatedText name="exampleTitle" /></h2>
            <p>Eleanor saved her life insurance policy for her husband, Marcus. Follow this fictional example to see what happens when he asks to open it.</p>
            <PolicySpecimen />
          </div>
        </section>
        <section id="access-preview" className={s.chapters} aria-labelledby="plan-heading">
          <VaultDial />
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
          <CreateVault />
        </section>
      </main>
      <PublicFooter fullWidth />
    </>
  );
}
