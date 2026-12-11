"use client";

import { useId, useRef, useState, type ComponentProps } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "./input";
import { Popover, PopoverAnchor, PopoverContent } from "./popover";

interface Choice {
  value: string;
  label: string;
  disabled?: boolean;
}

type ComboboxProps = Omit<ComponentProps<typeof Input>, "value" | "defaultValue" | "onChange"> & {
  options: readonly Choice[];
  value: string;
  onValueChange: (value: string) => void;
};

export function Combobox({ options, value, onValueChange, className, onBlur, onFocus, onKeyDown, ...props }: ComboboxProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const activeOption = useRef<HTMLLIElement>(null);
  const matching = options.filter((option) => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const selectable = matching.flatMap((option, index) => option.disabled ? [] : [index]);
  const selected = options.find((option) => option.value === value);

  function choose(option: Choice) {
    onValueChange(option.value);
    setOpen(false);
  }

  function move(direction: number) {
    if (!selectable.length) return;
    const position = selectable.indexOf(active);
    const next = position < 0
      ? (direction === 1 ? 0 : selectable.length - 1)
      : Math.max(0, Math.min(selectable.length - 1, position + direction));
    setActive(selectable[next]);
    requestAnimationFrame(() => activeOption.current?.scrollIntoView({ block: "nearest" }));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative">
          <Input
            {...props}
            className={cn("min-h-11 pr-9", className)}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={open && matching[active] ? `${listId}-${active}` : undefined}
            value={open ? query : (selected?.label ?? "")}
            onFocus={(event) => {
              onFocus?.(event);
              if (!open && !event.defaultPrevented) event.currentTarget.select();
            }}
            onClick={() => {
              if (!open) {
                setQuery("");
                setActive(-1);
                setOpen(true);
              }
            }}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setActive(-1);
              setOpen(true);
            }}
            onBlur={(event) => {
              onBlur?.(event);
              setOpen(false);
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event);
              if (event.defaultPrevented) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (!open) {
                  setQuery("");
                  setOpen(true);
                  const first = options.findIndex((option) => !option.disabled);
                  const last = options.findLastIndex((option) => !option.disabled);
                  setActive(event.key === "ArrowDown" ? first : last);
                } else {
                  move(event.key === "ArrowDown" ? 1 : -1);
                }
              }
              if (event.key === "Enter" && open && matching[active] && !matching[active].disabled) {
                event.preventDefault();
                choose(matching[active]);
              }
              if (event.key === "Escape" && open) {
                event.preventDefault();
                setOpen(false);
              }
            }}
          />
          <ChevronsUpDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
        </div>
      </PopoverAnchor>
      <PopoverContent
        role="presentation"
        align="start"
        className="w-(--radix-popover-trigger-width) p-1"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <ul id={listId} role="listbox" aria-label="Matching options" className="max-h-64 overflow-auto">
          {matching.map((option, index) => (
            <li
              key={option.value}
              ref={active === index ? activeOption : undefined}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={value === option.value}
              aria-disabled={option.disabled}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-sm aria-disabled:cursor-not-allowed aria-disabled:opacity-55",
                active === index && "bg-accent-soft text-accent"
              )}
              onMouseDown={(event) => event.preventDefault()}
              onPointerMove={() => { if (!option.disabled) setActive(index); }}
              onClick={() => { if (!option.disabled) choose(option); }}
            >
              {option.label}
              {value === option.value && <Check aria-hidden className="size-4" />}
            </li>
          ))}
        </ul>
        {!matching.length && <p className="p-2 text-sm text-ink-muted" role="status">No matching options.</p>}
      </PopoverContent>
    </Popover>
  );
}
