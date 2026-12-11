"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { Search } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface PortalCommand {
  label: string;
  keywords?: string;
  run: () => void;
}

export default function CommandPalette({
  commands, onClose, focusTarget,
}: {
  commands: readonly PortalCommand[];
  onClose: () => void;
  focusTarget: RefObject<HTMLElement | null>;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const list = useId();
  const input = useRef<HTMLInputElement>(null);
  const filtered = commands.filter((command) =>
    `${command.label} ${command.keywords ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );

  function activate(command: PortalCommand) {
    onClose();
    command.run();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        heading="Find a page or action"
        description="Use the arrow keys to choose a result and Enter to open it."
        className="gap-3"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focusTarget.current?.focus();
        }}
      >
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            ref={input}
            className="min-h-11 pl-9"
            aria-label="Search pages and actions"
            role="combobox"
            aria-expanded
            aria-autocomplete="list"
            aria-controls={list}
            aria-activedescendant={filtered[selected] ? `${list}-${selected}` : undefined}
            value={query}
            onChange={(event) => { setQuery(event.currentTarget.value); setSelected(0); }}
            onKeyDown={(event) => {
              if (!filtered.length) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const change = event.key === "ArrowDown" ? 1 : -1;
                const index = (selected + change + filtered.length) % filtered.length;
                setSelected(index);
                document.getElementById(`${list}-${index}`)?.scrollIntoView({ block: "nearest" });
              }
              if (event.key === "Enter" && filtered[selected]) {
                event.preventDefault();
                activate(filtered[selected]);
              }
            }}
          />
        </div>
        <ul id={list} role="listbox" aria-label="Matching pages and actions" className="max-h-60 overflow-y-auto">
          {filtered.map((command, index) => (
            <li
              key={command.label}
              id={`${list}-${index}`}
              role="option"
              aria-selected={selected === index}
              className={cn("flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm", selected === index && "bg-accent-soft font-medium text-accent")}
              onMouseDown={(event) => event.preventDefault()}
              onPointerMove={() => setSelected(index)}
              onClick={() => activate(command)}
            >
              {command.label}
            </li>
          ))}
        </ul>
        {!filtered.length && <p role="status" className="text-sm text-ink-muted">No matching pages or actions.</p>}
      </DialogContent>
    </Dialog>
  );
}
