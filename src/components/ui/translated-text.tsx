"use client";

import { useAccessibility } from "@/components/providers/accessibility-provider";
import type { MessageKey } from "@/i18n/messages";

export function TranslatedText({ name }: { name: MessageKey }) {
  const { t } = useAccessibility();
  return <>{t(name)}</>;
}
