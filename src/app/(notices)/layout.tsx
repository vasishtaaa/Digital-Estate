import Link from "next/link";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { DEMO_NOTICE } from "@/lib/demo-notice";
import s from "./notice.module.css";

export default function NoticeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main id="main" className={s.page}>
        <small>Private college demo · {DEMO_NOTICE}</small>
        {children}
        <nav aria-label="Demo information">
          <Link href="/terms">Demo terms</Link>
          <Link href="/privacy">Privacy notice</Link>
          <Link href="/contact">Contact &amp; grievances</Link>
        </nav>
      </main>
      <PublicFooter />
    </>
  );
}
