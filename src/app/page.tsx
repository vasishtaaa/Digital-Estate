import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { PublicFooter } from "@/components/layout/public-footer";
import { PolicySpecimen } from "@/components/landing/policy-specimen";
import s from "./landing.module.css";

export default function LandingPage() {
  return (
    <div className={s.page}>
      <a className={s.skip} href="#main">Skip to content</a>
      <PublicHeader />
      <main id="main" className={s.main}>
        <section className={s.hero}>
          <div>
            <h1>A place for the papers your family <em>will need.</em></h1>
            <p>Keep insurance policies, property records and personal instructions in one private vault. Choose who can open each file when the time comes.</p>
            <div className={s.actions}>
              <Link className={s.primary} href="/register">Create your vault <span aria-hidden="true">↗</span></Link>
              <Link className={s.signIn} href="/login" aria-label="Sign in to your vault">Sign in</Link>
              <a className={s.secondary} href="#example">See how access works <span aria-hidden="true">↓</span></a>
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
        <section className={s.start}>
          <h2>Start with one document.</h2>
          <Link className={s.primary} href="/register">Create your vault <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
