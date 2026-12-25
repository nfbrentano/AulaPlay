"use client";

import { useLocale } from "@/components/LocaleProvider";
import { LoadingState } from "@/components/ui";

export default function Loading() {
  const { t } = useLocale();

  return <LoadingState layout="page" label={t.common.loading} />;
}
