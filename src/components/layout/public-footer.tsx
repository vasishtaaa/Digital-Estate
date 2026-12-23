import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import s from "./public-footer.module.css";

const groups = [
  { name: "Discover", links: [["About DigitalEstate", "/about"], ["How It Works", "/how-it-works"], ["Security & Privacy", "/security"]] },
  { name: "Your access", links: [["Owner Vault", "/dashboard"], ["Beneficiary Portal", "/beneficiary"], ["Trusted Verifier Console", "/verifier"]] },
  { name: "Policies & help", links: [["Privacy notice", "/privacy"], ["Demo terms", "/terms"], ["Contact & grievances", "/contact"]] },
];

export function PublicFooter({ fullWidth = false }: { fullWidth?: boolean }) {
  return (
    <footer className={s.footer}>
      <div className={fullWidth ? undefined : s.contained}>
        <div className={s.columns}>
          <div>
            <Link href="/"><DigitalEstateLogo size={40} /><span className="sr-only"> home</span></Link>
            <p className={s.intro}>A private college project exploring how families can share important records.</p>
          </div>
          {groups.map(group => (
            <nav key={group.name} aria-label={group.name}>
              <h2>{group.name}</h2>
              {group.links.map(([label, href]) => (
                <Link key={href} href={href}>{label}<ArrowUpRight size={14} aria-hidden /></Link>
              ))}
            </nav>
          ))}
        </div>
        <div className={s.fine}>
          <strong>Private demo · India · 18+</strong>
          <p>Use fictional records only. File access doesn’t create a will or transfer ownership.</p>
          <a href="#main">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}
