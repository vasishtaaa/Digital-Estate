"use client";

import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { PolicySpecimen } from "@/components/landing/policy-specimen";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import s from "./landing.module.css";

export default function LandingPage() {
  const { t } = useAccessibility();
  return (
    <div className={s.page}>
      <a className={s.skip} href="#main">{t("landingSkip")}</a>
      <PublicHeader />
      <main id="main" className={s.main}>
        <section className={s.hero}>
        <div className={s.heroCopy}>
          <p className={s.eyebrow}>{t("homeEyebrow")}</p>
          <h1>{t("protectWhatMatters")}<br /><span>{t("passItOn")}</span></h1>
          <p className={s.description}>{t("homeDescription")}</p>
            <div className={s.actions}>
            <Link className={s.primary} href="/register">{t("createYourVault")} <span aria-hidden="true">↗</span></Link>
            <a className={s.secondary} href="#example">{t("seeHowAccessWorks")} <span aria-hidden="true">↓</span></a>
            </div>
            <p className={s.accountPrompt}>{t("alreadyHaveVault")} <Link href="/login">{t("signIn")}</Link></p>
          </div>
          <figure className={s.archive} aria-label={t("illustrationLabel")}>
            <div className={s.spotlight} aria-hidden="true" />
            <div className={s.policyCard} aria-hidden="true">
              <svg className={s.policyIcon} viewBox="0 0 32 32" fill="none">
                <path d="M9 3.5h9l7 7V28H9V3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M18 3.5v7h7M12.5 18.5h9" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <rect x="5" y="19" width="10" height="8" rx="2" fill="#0B0B0C" stroke="currentColor" strokeWidth="1.8" />
                <path d="M7.5 19v-2a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              <p className={s.policyTitle}>Life insurance policy</p>
              <p className={s.policyDetail}>Shared only when you choose</p>
              <div className={s.policyRule} />
              <p className={s.policyLabel}>PRIVATE FAMILY RECORD</p>
            </div>
          </figure>
        </section>
        <section className={s.chapters} aria-labelledby="plan-heading">
          <div className={s.chapterHeading}>
            <p className={s.eyebrow}>{t("chapterEyebrow")}</p>
            <h2 id="plan-heading">{t("chapterTitle")}</h2>
          </div>
          <ol className={s.steps}>
            <li><h3>{t("chapterOne")}</h3><p>{t("chapterOneDescription")}</p></li>
            <li><h3>{t("chapterTwo")}</h3><p>{t("chapterTwoDescription")}</p></li>
            <li><h3>{t("chapterThree")}</h3><p>{t("chapterThreeDescription")}</p></li>
          </ol>
        </section>
        <section id="example" className={s.example}>
          <div className={s.intro}>
            <h2>{t("exampleTitle")}</h2>
            <p>{t("exampleDescription")}</p>
          </div>
          <PolicySpecimen />
        </section>
        <section className={s.start}>
          <h2>{t("startWithOneDocument")}</h2>
          <Link className={s.primary} href="/register">{t("createYourVault")} <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
