# [FEAT] Publicação 100% Gratuita no Google (Cloud Firestore + Firebase Hosting Spark) com CI/CD no GitHub

> **Status:** Concluída (atualizada com decisões posteriores de Zero-Celular e `/aiKeys` client-side; CI/CD validado no GitHub Actions `49434962814`)
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-14 · **Atualizada em:** 2026-12-14

## Detalhes da Atividade

- **O que precisa ser feito:** Publicar toda a aplicação **AulaPlay** de forma **100% gratuita e sem cartão de crédito** na infraestrutura do Google (**Firebase Plano Spark Gratuito**, projeto `aulaplay-web`), combinando:
  1. **Banco de Dados e Autenticação no Google:** publicação em produção do **Cloud Firestore** (`(default)` em `southamerica-east1`, regras `firestore.rules` e índices `firestore.indexes.json`) e **Firebase Authentication** (Google Sign-In e E-mail/Senha).
  2. **Front-end no Google (`https://aulaplay-web.web.app`):** configuração do **Firebase Hosting** (`firebase.json` com CDN SSL global, `cleanUrls`, headers de segurança CSP/COOP e rewrites nativos de SPA) servindo o build estático otimizado do Next.js (`apps/lousa-viva/out`).
  3. **Código e Deploy Contínuo no GitHub (`nfbrentano/AulaPlay`):** pipeline automatizado no **GitHub Actions** que executa testes, valida ausência de segredos e publica automaticamente tanto o banco (regras/índices do Firestore) quanto o front-end (Firebase Hosting Live + Preview Channels em PRs) a cada push na branch `main`.
- **Problema e evidência:**
  1. O projeto Firebase `aulaplay-web` (`southamerica-east1`, `freeTier: true`) e o repositório público `https://github.com/nfbrentano/AulaPlay` já existem, mas o `firebase.json` atual configura apenas `firestore`, `auth` e `emulators` — sem bloco `hosting` e sem pipeline de deploy automatizado no GitHub Actions.
  2. O front-end `apps/lousa-viva` depende hoje de `export const dynamic = "force-dynamic"`, `InMemorySessionStore` em memória Node.js e Route Handlers `/api/*`, o que impede a geração do pacote estático (`output: "export"`) necessário para rodar gratuitamente no Firebase Hosting (Plano Spark, sem exigir upgrade para o plano pago Blaze).
  3. A extensão Chrome (`packages/stacy-extension/src/manifest.json`) autoriza hoje `http://localhost/*`, mas ainda não inclui `https://aulaplay-web.web.app/*` em `host_permissions` para envio direto à produção sem prompt extra.
- **Impacto de não fazer:** O AulaPlay fica restrito a `localhost:3000` ou exigiria cartão de crédito (plano Blaze) para hospedar servidor Node.js, impedindo o uso imediato, público e custo-zero por professores em sala de aula.
- **Para quem é destinado:** Professores autenticados que acessam `https://aulaplay-web.web.app` em qualquer computador/lousa escolar, alunos que entram nas salas via PIN/QR Code (`/j/<pin>`) no celular sem login, e mantenedores do repositório público `nfbrentano/AulaPlay`.
- **História de usuário:** Como professor usando o AulaPlay, quero acessar a plataforma gratuitamente em `https://aulaplay-web.web.app` com login Google/E-mail e ter meus baralhos e partidas salvos no banco de dados do Google (Cloud Firestore), enquanto toda atualização enviada ao GitHub é publicada automaticamente com segurança.
- **Como saberemos que deu certo:**
  - `https://aulaplay-web.web.app` e `https://aulaplay-web.firebaseapp.com` no ar com SSL ativo, `0` custo mensal (100% Plano Spark Free) e `0` erros `404` ao navegar ou recarregar (`F5`) rotas como `/lobby/<sessionId>`, `/play/<sessionId>`, `/results/<sessionId>` e `/j/<pin>`.
  - Regras `firestore.rules` e índices `firestore.indexes.json` publicados no banco `(default)` (`southamerica-east1`) de `aulaplay-web`.
  - Push em `main` no repositório público `nfbrentano/AulaPlay` executa testes e publica automaticamente no Google Firebase em `< 4 minutos`.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Publicar no Google Firebase (`aulaplay-web`, banco `(default)` em `southamerica-east1`) as regras `firestore.rules` (autoria/atualização via subagente `firestore-rules-author`), os índices `firestore.indexes.json` e os provedores do Firebase Auth (**Google** e **E-mail/Senha**), utilizando os domínios nativos já autorizados `aulaplay-web.web.app` e `aulaplay-web.firebaseapp.com`. | P0 | CA01, CA06 |
| RF02 | Estender o modelo de dados no Cloud Firestore (e respectivas regras `firestore.rules`) para substituir o `InMemorySessionStore` no modo estático: subcoleção `/teachers/{uid}/sessions/{sessionId}` (sessão ativa e `GameSessionSummary` exclusivos do professor dono) e coleção `/publicRooms/{pin}` (documento leve sem PII com `pin`, `realtimeWsUrl`, `deckTitle` e `expiresAt`, escrita restrita a professor autenticado e leitura unitária `get` pública por PIN, proibindo `list`). | P0 | CA02, CA06, CA07 |
| RF03 | Configurar o bloco `"hosting"` em `firebase.json` apontando para `"public": "apps/lousa-viva/out"`, com `"cleanUrls": true`, `"trailingSlash": false`, headers de segurança HTTP (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Cross-Origin-Opener-Policy: same-origin-allow-popups` em `/login`) e `rewrites` nativos de SPA para `/lobby/**`, `/play/**`, `/results/**` e `/j/**`. | P0 | CA03, CA04 |
| RF04 | Adicionar modo de exportação estática condicional em `apps/lousa-viva` (`NEXT_STATIC_EXPORT=true` -> `output: "export"`, `images: { unoptimized: true }` em `next.config.ts`), adaptando a resolução de `sessionId` e `pin` nas páginas `/lobby`, `/play`, `/results` e `/j` para funcionar tanto em rotas estáticas com rewrite do Firebase Hosting (`/lobby/<sessionId>`, `/j/<pin>`) quanto no `next dev` local. | P0 | CA03, CA04 |
| RF05 | Garantir operação 100% client-side no front-end publicado em `aulaplay-web.web.app` para: autenticação Firebase (`AuthProvider` sem depender de `/api/auth/session` quando estático), aulas Demo, reabertura de baralhos salvos no Firestore, importação no navegador de arquivos PPTX (`jszip` + `fast-xml-parser`), PDF com camada de texto (`unpdf`/client fallback), Texto e JSON via `@lousa-viva/quiz-extractor`, persistindo sessão e resultados no Firestore + `localStorage`. | P0 | CA02, CA04 |
| RF06 | Suportar variável opcional `NEXT_PUBLIC_API_BASE_URL` para delegar chamadas de IA multimodal (`/api/ingest/vision`) caso um BFF externo seja conectado futuramente, e exibir orientação clara em PT-BR (sugerindo exportação PPTX/PDF textual ou Demos) quando acionada captura puramente visual sem BFF configurado — nunca expondo `GEMINI_API_KEY` no cliente. | P1 | CA05, CA08 |
| RF07 | Criar workflow `.github/workflows/firebase-deploy.yml` no repositório público `nfbrentano/AulaPlay` para: instalar dependências, compilar pacotes do monorepo, executar suítes de teste + varredura anti-segredos e publicar automaticamente `firestore:rules`, `firestore:indexes` e `hosting` no projeto `aulaplay-web` em pushes na `main` (e Preview Channels em Pull Requests). | P0 | CA01, CA03, CA08 |
| RF08 | Atualizar `packages/stacy-extension/src/manifest.json` e `popup/popup.html` incluindo `https://aulaplay-web.web.app/*` e `https://aulaplay-web.firebaseapp.com/*` em `host_permissions`, permitindo que a extensão envie slides extraídos diretamente para o AulaPlay publicado no Google via `/launch?mode=fragment#payload=...` sem exigir servidor intermediário para payloads `<= 240 KB`. | P1 | CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **100% Plano Spark Gratuito (Sem Cartão):** A solução deve utilizar exclusivamente recursos contemplados no Firebase Spark Free (`Cloud Firestore Standard` até 1 GiB / 50k leituras/dia / 20k escritas/dia, `Firebase Auth` gratuito para Google e E-mail/Senha, e `Firebase Hosting` até 10 GB storage / 360 MB/dia CDN), sem exigir Cloud Functions ou plano Blaze. | P0 | CA01, CA03 |
| RNF02 | **Zero Segredos no Bundle Estático (OWASP):** Nenhuma chave privada (`GEMINI_API_KEY`, `MEDIA_PROXY_SECRET`, `FIREBASE_TOKEN` ou JSON de Service Account) pode constar em variáveis `NEXT_PUBLIC_*` ou nos arquivos gerados em `apps/lousa-viva/out/`; o pipeline de build deve falhar automaticamente se detectar vazamento. | P0 | CA08 |
| RNF03 | **Privacidade / LGPD Escolar:** As rotas de estudante (`/j` e `/j/<pin>`) permanecem isentas de login Firebase Auth e nenhum dado pessoal de aluno é armazenado em `/publicRooms/{pin}` ou em qualquer coleção do Firestore. | P0 | CA07 |
| RNF04 | **Proteção de Cota Firestore:** Consultas de listagem na UI limitadas a `limit(10)` e travadas em `firestore.rules` com `request.query.limit <= 50`; documentos limitados a `<= 150 KB`; zero listeners `onSnapshot` globais na home. | P0 | CA02, CA06 |
| RNF05 | **Performance e Confiabilidade de Deploy:** Pipeline do GitHub Actions deve concluir build + testes + deploy em `< 4 minutos`; `https://aulaplay-web.web.app` deve servir todas as rotas com HTTPS válido e headers de segurança equivalentes ao `security-headers.ts`. | P1 | CA03, CA04 |

### Dependências técnicas

- Projeto Google Firebase ativo no plano Spark: `aulaplay-web` (Project Number `519456372933`, Web App `1:519456372933:web:998ad65c38d8458fced8ac`, Firestore `(default)` em `southamerica-east1`).
- Repositório GitHub público: `https://github.com/nfbrentano/AulaPlay` (branch `main`).
- Subagente especialista obrigatório `firestore-rules-author` para qualquer edição em `firestore.rules`.
- Arquivos impactados na implementação:
  - `firebase.json`, `firestore.rules`, `firestore.indexes.json`
  - `apps/lousa-viva/next.config.ts`
  - `apps/lousa-viva/src/lib/teacher-firestore.ts` e `apps/lousa-viva/src/lib/client-ingest.ts` (fluxo estático client-side)
  - `apps/lousa-viva/src/components/{AuthProvider.tsx,LauncherClient.tsx,LobbyClient.tsx,ResultsClient.tsx}`
  - `apps/lousa-viva/src/app/{lobby,play,results,j}/**`
  - `packages/stacy-extension/src/{manifest.json,service-worker.js,popup/popup.html}`
  - `.github/workflows/firebase-deploy.yml`

### Recursos necessários

- Conta Google autenticada no Firebase CLI (`nfgbrentano@gmail.com`) com permissão de Owner/Editor no projeto `aulaplay-web`.
- Configuração no repositório GitHub `nfbrentano/AulaPlay` (**Settings -> Secrets and variables -> Actions**):
  - **Secret:** `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB` (chave JSON de Service Account gerada pelo Firebase para deploy automatizado do Hosting e Firestore Rules pelo GitHub Actions).
  - **Variables (públicas do Web SDK):** `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (`aulaplay-web.firebaseapp.com`), `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (`aulaplay-web`), `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` (`519456372933`), `NEXT_PUBLIC_FIREBASE_APP_ID` (`1:519456372933:web:998ad65c38d8458fced8ac`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o projeto Google Firebase `aulaplay-web` no plano Spark gratuito, quando executado o deploy não-interativo de `firestore:rules` e `firestore:indexes`, então o banco `(default)` em `southamerica-east1` aplica as regras atualizadas em produção e o Firebase Auth aceita login Google e E-mail/Senha em `https://aulaplay-web.web.app`.
- [x] **CA02:** Dado que um professor faz login em `https://aulaplay-web.web.app/login`, quando gera um jogo a partir de uma aula Demo, arquivo PPTX/Texto/JSON ou reabre um baralho salvo, então o perfil `/teachers/{uid}`, o baralho `/teachers/{uid}/decks/{deckId}` e a sessão `/teachers/{uid}/sessions/{sessionId}` são persistidos no Cloud Firestore e podem ser acessados de outro computador ao autenticar na mesma conta.
- [x] **CA03:** Dado um push na branch `main` do repositório público `nfbrentano/AulaPlay`, quando o workflow `.github/workflows/firebase-deploy.yml` finaliza, então o front-end estático `apps/lousa-viva/out` e as regras do Firestore são publicados automaticamente no Google, tornando `https://aulaplay-web.web.app` acessível via HTTPS com todos os estilos, imagens `/demos/*.png` e download `aulaplay-extension.zip` funcionando sem erros `404`. *(Validado na execução `49434962814` com `success` em `1m36s`)*
- [x] **CA04:** Dado que o professor está em `https://aulaplay-web.web.app/lobby/<sessionId>`, `/play/<sessionId>` ou `/results/<sessionId>` (ou aciona a extensão Chrome apontando para `https://aulaplay-web.web.app`), quando recarrega a página (`F5`) ou abre via `#payload=...`, então os rewrites do `firebase.json` servem a aplicação sem erro `404` e restauram a sessão do `localStorage` / Cloud Firestore.
- [x] **CA05:** Dado que o AulaPlay está rodando no Firebase Hosting Spark (sem servidor Node.js / sem `NEXT_PUBLIC_API_BASE_URL`), quando o professor envia uma imagem avulsa ou aciona captura puramente visual sem chave Gemini ativa em `/aiKeys`, então a UI exibe mensagem clara em PT-BR orientando o cadastro em `/admin` ou uso de PPTX/Texto/JSON, sem erro não tratado. *(Evoluído posteriormente em `SDD/DONE/2026-12-14_fix-processamento-imagens-gemini-producao.md` para suportar visão/documentos via `/aiKeys` quando houver chave ativa)*
- [x] **CA06:** Dado as regras `firestore.rules` ativas em `aulaplay-web`, quando um professor `uid_A` tenta ler ou alterar dados em `/teachers/uid_B/**`, quando qualquer cliente tenta executar `list` na coleção `/publicRooms` ou tenta gravar payload `> 150 KB`, então o Cloud Firestore bloqueia com `PERMISSION_DENIED`.
- [x] **CA07 (escopo revisado · Zero-Celular por enquanto):** Dado que a plataforma hospedada PartyKit foi encerrada em 23/10/2026 e foi decidido manter o QR Code Ao Vivo desligado por enquanto, as rotas `/j` e `/j/<pin>` exibem `StudentModeDisabledNotice` sem redirecionar para `/login` e sem gravar PII no Firestore, preservando a regra `/publicRooms` para futura reativação.
- [x] **CA08 (caso negativo de segurança):** Dado o diretório estático `apps/lousa-viva/out` gerado para publicação no Firebase Hosting, quando executada a verificação automatizada de segredos, então **nenhum** arquivo contém `GEMINI_API_KEY`, `MEDIA_PROXY_SECRET`, `FIREBASE_TOKEN` ou chaves privadas de Service Account.

## O que a atividade não inclui

- Ativação do plano pago Firebase Blaze (Cloud Functions, Cloud Run ou Firebase App Hosting SSR): motivo: decisão explícita de operar 100% no plano gratuito Spark do Google sem exigir cartão de crédito.
- Hospedagem do servidor WebSocket `apps/lousa-realtime` no Firebase Hosting: motivo: o Firebase Hosting Spark serve arquivos estáticos em CDN; salas realtime continuam desacopladas via `NEXT_PUBLIC_REALTIME_WS_URL` (ex.: PartyKit/Cloudflare free tier quando desejado), enquanto os modos presenciais na lousa (*Batalha de Equipes* e *Desafio Coletivo*) funcionam integralmente sem WebSocket.
- Domínio próprio pago (`.com.br`): motivo: os domínios gratuitos `aulaplay-web.web.app` e `aulaplay-web.firebaseapp.com` já incluem certificado SSL automático e autorização OAuth nativa no Google.

### Considerado para o futuro (P2)

- Integração opcional com **Firebase AI Logic** (com Firebase App Check + reCAPTCHA Enterprise) ou micro-BFF em Cloud Run caso se deseje habilitar extração multimodal Gemini na nuvem em produção.
- Publicação da extensão Chrome na Chrome Web Store com `DEFAULT_LOUSA_ORIGIN = "https://aulaplay-web.web.app"`.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | O repositório `https://github.com/nfbrentano/AulaPlay` já é público? | PO / Usuário | Não | **Resolvido:** Sim, repositório já é público no GitHub. |
| D02 | Publicar front-end no GitHub Pages ou concentrar front-end + banco 100% no Google de forma gratuita (Plano Spark)? | PO / Usuário | Não | **Resolvido:** Tudo no Google sem cartão (Plano Spark Free): Front-end no **Firebase Hosting** (`aulaplay-web.web.app`) + Banco **Cloud Firestore** + **Firebase Auth**, com deploy automático via **GitHub Actions**. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Validação e deploy de `firestore.rules` e `firestore.indexes.json` | integração / CLI | CA01, CA06 | Rodar testes unitários de regras para `/teachers/{uid}/{decks,sessions}` e `/publicRooms/{pin}` e executar `npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project aulaplay-web --non-interactive`. | 100% dos testes de permissão/negação passam e regras ficam ativas no Google Cloud. |
| CT02 | Build estático `NEXT_STATIC_EXPORT=true` e emulação local do Firebase Hosting | integração | CA03, CA04 | Gerar `apps/lousa-viva/out` e testar rewrites de `/lobby/sess_1`, `/play/sess_1`, `/results/sess_1` e `/j/482910`. | Todas as páginas e assets carregam com HTTP `200` e resistem a reload (`F5`). |
| CT03 | Fluxo completo do professor autenticado persistindo no Firestore | integração / manual | CA02 | Logar em `/login`, iniciar partida via Demo e via upload PPTX/Texto no navegador, concluir jogo e verificar `/teachers/{uid}/decks` e `/teachers/{uid}/sessions`. | Baralho e resumo salvos no Cloud Firestore e recuperáveis após limpar cache local. |
| CT04 | Integração da extensão Chrome via `#payload=` com `aulaplay-web.web.app` | unit / manual | CA04 | Configurar URL `https://aulaplay-web.web.app` na extensão e extrair slides de Google Slides/Web. | Extensão abre `/launch?mode=fragment#payload=...` em `aulaplay-web.web.app` e cria sessão no navegador/Firestore. |
| CT05 | Feedback amigável para captura visual sem BFF server-side | unit | CA05 | Acionar upload de imagem pura no modo estático sem `NEXT_PUBLIC_API_BASE_URL`. | Exibe orientação clara em PT-BR sem erro 500/404 bruto. |
| CT06 | Acesso anônimo de aluno em `/j/<pin>` | integração | CA07 | Abrir `https://aulaplay-web.web.app/j/482910` em aba anônima sem sessão Firebase Auth. | Página abre direto na entrada de apelido/sala sem redirecionar para `/login` e sem gravar PII. |
| CT07 | Auditoria automatizada anti-vazamento de segredos em `out/` e workflow GitHub Actions | unit / CI | CA03, CA08 | Executar script de varredura sobre `apps/lousa-viva/out` e validar sintaxe de `.github/workflows/firebase-deploy.yml`. | `0` segredos privados presentes no bundle estático e workflow pronto para deploy contínuo. |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- SDD base de autenticação e Firestore: `SDD/DONE/2026-12-07_login-firebase-e-firestore-free.md`
- Repositório GitHub (código + GitHub Actions CI/CD): `https://github.com/nfbrentano/AulaPlay`
- URL de produção no Google Firebase Hosting: `https://aulaplay-web.web.app`
- Console Google Firebase (`aulaplay-web`): `https://console.firebase.google.com/project/aulaplay-web/overview`
- Console Cloud Firestore (`southamerica-east1`): `https://console.firebase.google.com/project/aulaplay-web/firestore/databases/-default-/data`
- Protótipo / mockup: N/A
- Issue / PR relacionado: N/A
