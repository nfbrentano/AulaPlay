# Deploy de Produção e CI/CD (AulaPlay · Spark Free)

Este guia resume a configuração de deploy e CI/CD do AulaPlay (`https://aulaplay-web.web.app`) no plano gratuito **Firebase Hosting Spark + Cloud Firestore**.

> **Nota sobre o modo QR Code Ao Vivo:** A plataforma hospedada do PartyKit (`*.partykit.dev`) foi encerrada em 23/10/2026. Por decisão de produto em 14/12/2026, o modo QR Code Ao Vivo e as rotas de ingresso por celular (`/j`) foram desativados na interface; o AulaPlay opera 100% no modo Zero-Celular projetado na lousa sem necessidade de servidor WebSocket externo. (Os módulos internos de `apps/lousa-realtime` foram mantidos no repositório caso deseje migrar para `partyserver`/Cloudflare Workers no futuro.)

## 1. Deploy Manual via Firebase CLI

```bash
corepack pnpm --filter @lousa-viva/contracts --filter @lousa-viva/quiz-extractor --filter @lousa-viva/stacy-connector --filter @lousa-viva/stacy-extension --filter @lousa-viva/realtime build
corepack pnpm -r typecheck
corepack pnpm -r lint
corepack pnpm -r test
corepack pnpm --filter @lousa-viva/web build:static
node apps/lousa-viva/scripts/scan-static-secrets.mjs
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,hosting --project aulaplay-web --non-interactive
```

## 2. Configurar GitHub Actions (`.github/workflows/firebase-deploy.yml`)

No repositório `nfbrentano/AulaPlay` em **Settings → Secrets and variables → Actions**:

### Repository Secrets (`Secrets`)
| Nome | Valor esperado |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB` | JSON completo da Service Account do projeto `aulaplay-web` com permissão de deploy no Firebase Hosting e Firestore Rules/Indexes. |

### Repository Variables (`Variables`)
| Nome | Valor esperado | Observação |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Web API Key pública do projeto Firebase `aulaplay-web` | Lida no build estático via `vars.NEXT_PUBLIC_FIREBASE_API_KEY`. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `aulaplay-web.firebaseapp.com` | Opcional (já tem fallback no workflow). |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `aulaplay-web` | Opcional (já tem fallback no workflow). |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `aulaplay-web.firebasestorage.app` | Opcional (já tem fallback no workflow). |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `519456372933` | Opcional (já tem fallback no workflow). |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `1:519456372933:web:998ad65c38d8458fced8ac` | Opcional (já tem fallback no workflow). |
| `NEXT_PUBLIC_REALTIME_WS_URL` | `wss://...` | Opcional — necessário apenas se reativar o modo QR Code Ao Vivo em Cloudflare Workers/PartyServer. |
