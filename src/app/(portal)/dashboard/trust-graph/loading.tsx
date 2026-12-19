import { LoadingSurface } from "@/components/layout/workspace-loader";
import s from "../safety.module.css";

export default function GraphLoading() {
  return (
    <LoadingSurface>
      <div className={s.heading}><h2>Loading trust graph…</h2></div>
      <div className={s.graphPlaceholder} aria-hidden>
        <svg viewBox="0 0 400 220" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M60 110 C130 110 115 45 185 45 S270 110 340 110 M60 110 H340 M60 110 C130 110 115 175 185 175 S270 110 340 110" />
          {[[60, 110], [185, 45], [185, 110], [185, 175], [340, 110]].map(([x, y]) => (
            <circle key={x + "-" + y} cx={x} cy={y} r="12" fill="var(--surface)" />
          ))}
        </svg>
      </div>
    </LoadingSurface>
  );
}
