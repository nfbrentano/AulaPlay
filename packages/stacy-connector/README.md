# `@lousa-viva/stacy-connector` — Guia Rápido de Integração (E-Stacy → Lousa Viva)

Conector oficial plug-and-play sem dependências de runtime (`0` deps, `< 5 KB` gzip) para plugar o botão **"Apps → Lousa Viva"** no player de slides da E-Stacy, além de alimentar a **Extensão Chrome MV3 de Piloto** (`packages/stacy-extension`).

---

## Opção 0 — Piloto Imediato sem tocar na E-Stacy (`packages/stacy-extension`)

Como `beta.e-stacy.com.br` pode aplicar `Content-Security-Policy` restritiva (que bloqueia bookmarklets `javascript:`) e `Cross-Origin-Opener-Policy` (que isola `window.opener`), para pilotos reais use a **Extensão Chrome Manifest V3**:

1. Abra `chrome://extensions` no Google Chrome e ative o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e selecione a pasta `packages/stacy-extension/dist` (ou extraia `stacy-lousa-extension.zip` baixado na Home).
3. Abra qualquer aula em `beta.e-stacy.com.br` e clique no botão flutuante **"🎮 Criar Jogo na Lousa Viva"**.

---

## Opção 1 — Nível 1 (Botão Oficial no Frontend, 0 linhas de backend)

Ideal quando o player da E-Stacy já possui os slides carregados em memória no navegador. Suporta tanto `CanonicalLessonPayload` quanto objetos nativos da E-Stacy (`id` numérico, `index` 0-based e HTML Froala em `html`/`content`):

```ts
import { launchLousaViva } from "@lousa-viva/stacy-connector";

// Dentro do clique do botão "Apps → Lousa Viva"
launchLousaViva(
  {
    schemaVersion: "1.0",
    source: "stacy_postmessage",
    lesson: {
      id: String(lesson.id),
      title: lesson.title,
      subject: lesson.subject,
      grade: lesson.grade,
      bnccCodes: lesson.bnccCodes,
      language: "pt-BR",
    },
    slides: lesson.slides,
    returnUrl: window.location.href,
  },
  "https://lousa.stacy-addons.app",
);
```

### Resiliência COOP + Segurança do Handshake
1. Para payloads `<= 240 KB`, o conector anexa `#payload=<base64url>` no fragmento da URL (que nunca trafega em headers HTTP e funciona mesmo quando `Cross-Origin-Opener-Policy: same-origin` torna `window.opener === null`), limpando o fragmento imediatamente via `history.replaceState`.
2. Para payloads maiores, mantém o handshake `LOUSA_READY` → `STACY_LESSON_PAYLOAD` → `LOUSA_ACK` validando estritamente `event.origin` contra `ALLOWED_STACY_ORIGINS` + `nonce` único (nunca `"*"`).

---

## Opção 2 — Nível 2 (Deep Link + API Read-Only)

Para links compartilháveis ou integração com `callbackWebhook` (resumo agregado sem PII):

1. Gere um JWT efêmero (`5–10 min`, escopo `lesson:read:{lessonId}`).
2. Abra uma nova aba apontando para:
   ```text
   https://lousa.stacy-addons.app/launch?lessonId=lsn_8742&token=<JWT>&returnUrl=<ENCODED_URL>
   ```
3. O BFF da Lousa Viva limpa o `token` da barra de endereços imediatamente e consulta:
   ```http
   GET {STACY_API_BASE_URL}/api/v1/external/lessons/{lessonId}
   Authorization: Bearer <JWT>
   ```
4. A resposta pode seguir `CanonicalLessonPayload` ou o formato nativo da E-Stacy (normalizado em `mapStacyResponse.ts`).
