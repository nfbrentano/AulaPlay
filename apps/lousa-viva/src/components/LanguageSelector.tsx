"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";
import {
  CheckIcon,
  ChevronDownIcon,
  GameButton,
  LanguagesIcon,
} from "@/components/ui";
import { formatMessage, type AppLocale } from "@/lib/i18n";

export function LanguageSelector({ className = "" }: { className?: string }) {
  const { locale, t, setLocale } = useLocale();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = "language-selector-menu";

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      rootRef.current?.querySelector("button")?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const options: ReadonlyArray<readonly [AppLocale, string]> = [
    ["pt-BR", t.lang.ptBr],
    ["en-US", t.lang.enUs],
  ];
  const currentLabel = locale === "en-US" ? t.lang.enUs : t.lang.ptBr;

  function handleSelect(next: AppLocale) {
    setLocale(next);
    setOpen(false);
    rootRef.current?.querySelector("button")?.focus();
  }

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`.trim()}>
      <GameButton
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={formatMessage(
          open ? t.lang.closeSelectorAria : t.lang.openSelectorAria,
          { current: currentLabel },
        )}
        leftIcon={<LanguagesIcon />}
        rightIcon={<ChevronDownIcon />}
        onClick={() => setOpen((prev) => !prev)}
      >
        {currentLabel}
      </GameButton>

      <div
        id={menuId}
        role="group"
        aria-label={t.lang.selectorAria}
        hidden={!open}
        className="absolute right-0 top-full z-popover mt-2 w-40 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-surface p-1.5 text-left shadow-raised"
      >
        <div className="flex flex-col gap-1">
          {options.map(([id, label]) => {
            const active = locale === id;
            return (
              <GameButton
                key={id}
                variant="ghost"
                size="sm"
                aria-pressed={active}
                rightIcon={active ? <CheckIcon /> : undefined}
                onClick={() => handleSelect(id)}
                className={`w-full justify-between ${
                  active ? "bg-page text-content" : ""
                }`.trim()}
              >
                {label}
              </GameButton>
            );
          })}
        </div>
      </div>
    </div>
  );
}
