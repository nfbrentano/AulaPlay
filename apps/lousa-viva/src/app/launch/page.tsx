import { LaunchClient } from "@/components/LaunchClient";
import { getAllowedStacyOrigins } from "@/lib/env";
import { validateReturnUrl } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

interface LaunchPageProps {
  searchParams: Promise<{
    mode?: string;
    nonce?: string;
    lessonId?: string;
    openerOrigin?: string;
    returnUrl?: string;
  }>;
}

export default async function LaunchPage({ searchParams }: LaunchPageProps) {
  const params = await searchParams;
  const allowedOrigins = getAllowedStacyOrigins();
  const safeReturnUrl = validateReturnUrl(params.returnUrl, allowedOrigins);

  const isFragment = params.mode === "fragment";
  const isPostMessage = params.mode === "postmessage" && Boolean(params.nonce);
  const isDeepLink = Boolean(params.lessonId);

  const mode = isFragment
    ? "fragment"
    : isPostMessage
      ? "postmessage"
      : isDeepLink
        ? "deeplink"
        : "invalid";

  return (
    <LaunchClient
      mode={mode}
      nonce={params.nonce}
      lessonId={params.lessonId}
      openerOriginParam={params.openerOrigin}
      safeReturnUrl={safeReturnUrl}
      allowedStacyOrigins={allowedOrigins}
    />
  );
}
