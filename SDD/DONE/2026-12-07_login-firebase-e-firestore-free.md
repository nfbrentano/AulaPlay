# [FEAT] Login de Professores com Firebase Auth e Base de Dados Cloud Firestore (Plano Spark Gratuito)

> **Status:** Concluída
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-07 · **Atualizada em:** 2026-12-07

## Detalhes da Atividade

- **O que precisa ser feito:** Implementar autenticação de professores no **AulaPlay** (`apps/lousa-viva`) utilizando **Firebase Authentication** (**Google Sign-In** e **E-mail/Senha**) e integrar a base de dados **Cloud Firestore** (edição **Standard**, banco `(default)`, região `southamerica-east1`, elegível ao **plano Spark gratuito**) já provisionada no projeto Firebase `aulaplay-web`, persistindo o perfil do professor e seus baralhos/sessões recentes com isolamento estrito por `uid` via Security Rules — mantendo o acesso dos alunos via QR Code/PIN (`/j` e `/j/:pin`) **100% sem login** para conformidade com a LGPD escolar.
- **Problema e evidência:** Atualmente o AulaPlay não possui controle de acesso para professores nem persistência em nuvem vinculada à conta: qualquer visitante consegue acionar as rotas de geração de perguntas com IA (`/api/ingest/vision`, `/api/ingest/document`, `/api/ingest/payload`), consumindo cota da `GEMINI_API_KEY`, e os baralhos gerados ficam apenas em memória/localStorage efêmero sem vínculo ao professor.
- **Impacto de não fazer:** Exposição descontrolada das rotas de IA (risco de abuso de cota da API Gemini), impossibilidade de identificar professores em pilotos escolares e perda imediata do histórico/baralhos criados ao trocar de computador ou limpar o navegador da escola.
- **Para quem é destinado:** Professores que criam, revisam e projetam jogos no AulaPlay (autenticados via Firebase) e alunos que participam via QR Code/PIN (continuam sem conta e sem PII).
- **História de usuário:** Como professor usando o AulaPlay na escola ou em casa, quero entrar com minha conta Google ou e-mail e senha para proteger minhas aulas, acessar meus baralhos salvos com segurança e iniciar jogos rapidamente sem exigir cadastro dos meus alunos.
- **Como saberemos que deu certo:**
  - Professor autentica com Google ou E-mail/Senha em `< 5s`, cria/atualiza seu documento em `/teachers/{uid}` no Firestore (`aulaplay-web`) e acessa o Launcher (`/`).
  - Requisições não autenticadas para rotas protegidas de professor redirecionam para `/login` e chamadas diretas a `/api/ingest/*` sem token válido retornam `401`.
  - Alunos continuam entrando em `/j/[pin]` em 0 cliques de login e com 0 registros de PII no Firestore.
  - Operação 100% dentro das cotas gratuitas do plano Spark (`freeTier: true`: 1 GiB de armazenamento, 50.000 leituras/dia e 20.000 escritas/dia).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Provisionar projeto Firebase dedicado no plano Spark gratuito (`aulaplay-web`), registrar o Web App (`AulaPlay Web`) e criar o banco **Cloud Firestore** `(default)` em modo nativo, edição **Standard**, região `southamerica-east1` com `freeTier: true`. *(Infraestrutura já provisionada)* | P0 | CA01 |
| RF02 | Criar tela `/login` acessível com suporte a **Login com Google** (`signInWithPopup` com fallback limpo para bloqueio de popup), **Login com E-mail/Senha**, **Criar conta com E-mail/Senha** e **Recuperação de senha** (`sendPasswordResetEmail`), traduzindo erros do Firebase Auth para mensagens claras em PT-BR. | P0 | CA02, CA03 |
| RF03 | Persistir automaticamente no Cloud Firestore o perfil mínimo do professor em `/teachers/{uid}` (`uid`, `displayName`, `email`, `photoURL`, `provider`, `createdAt`, `lastLoginAt`) no primeiro login e atualizar `lastLoginAt` nos acessos seguintes. | P0 | CA02 |
| RF04 | Proteger as rotas do professor (`/`, `/launch`, `/lobby/[sessionId]`, `/play/[sessionId]`, `/results/[sessionId]`) exigindo autenticação ativa, redirecionando usuários não autenticados para `/login?next=<caminho_seguro>` (sanitizado contra open redirect), e mantendo `/j`, `/j/[pin]`, `/api/health` e `/api/rooms/[pin]` públicos para alunos sem login. | P0 | CA04, CA07 |
| RF05 | Proteger as APIs de ingestão e criação de sessão do professor (`/api/ingest/vision`, `/api/ingest/document`, `/api/ingest/payload`, `/api/ingest/stacy`, `/api/rooms`) exigindo verificação server-side do token de autenticação do Firebase (cookie de sessão seguro `HttpOnly` ou header `Authorization: Bearer <idToken>`), retornando `401 Unauthorized` quando ausente ou inválido. | P0 | CA05 |
| RF06 | Exibir no topo das páginas do professor um componente compacto de conta (`UserMenu`) com nome/e-mail (ou iniciais), indicador de sessão ativa e botão **"Sair"** (`signOut` + limpeza do cookie de sessão no servidor) redirecionando para `/login`. | P0 | CA04 |
| RF07 | Definir e publicar regras de segurança `firestore.rules` (autoria via subagente `firestore-rules-author`) garantindo que cada professor leia/escreva apenas seus próprios documentos (`/teachers/{uid}` e subcoleções `/teachers/{uid}/decks/{deckId}`), validando campos/tamanhos permitidos e negando qualquer acesso anônimo ou cruzado (`allow read, write: if false` por padrão). | P0 | CA06 |
| RF08 | Salvar metadados dos baralhos recentes gerados pelo professor em `/teachers/{uid}/decks/{deckId}` (limitado a `<= 50` documentos por conta ou paginação simples) para reabertura rápida na tela inicial sem reprocessar a IA, respeitando os limites do plano Spark gratuito. | P1 | CA08 |
| RF09 | Configurar arquivos declarativos do Firebase na raiz do workspace (`firebase.json` com blocos `auth.providers` e `firestore`, `.firebaserc` apontando para `aulaplay-web`, `firestore.rules` e `firestore.indexes.json`) com suporte a emuladores locais (`Auth :9099` e `Firestore :8080`). | P1 | CA01, CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Privacidade / LGPD Escolar:** Nenhum aluno deve ser obrigado a fazer login ou fornecer dados pessoais; coleções do Firestore armazenam exclusivamente dados do professor autenticado e metadados pedagógicos sem PII de estudantes. | P0 | CA07 |
| RNF02 | **Segurança (OWASP):** Chaves públicas do Firebase Web SDK ficam em `NEXT_PUBLIC_FIREBASE_*` apenas para inicialização do client; verificação server-side não confia em headers forjáveis do cliente; cookies de sessão usam `HttpOnly`, `SameSite=Lax` e `Secure` em produção; parâmetro `next` aceita apenas caminhos relativos internos (`/^\/(?!\/)/`). | P0 | CA04, CA05, CA06 |
| RNF03 | **Compatibilidade com CSP e Popup OAuth:** Ajustar `Content-Security-Policy` e `Cross-Origin-Opener-Policy` em `apps/lousa-viva/src/lib/security-headers.ts` (`same-origin-allow-popups` na rota `/login` e domínios oficiais `*.firebaseapp.com`, `*.googleapis.com`, `apis.google.com`, `accounts.google.com`) para que `signInWithPopup` do Google funcione sem bloqueios. | P0 | CA02 |
| RNF04 | **Eficiência no Plano Spark Free:** Evitar listeners `onSnapshot` globais desnecessários na tela inicial; preferir leituras pontuais (`getDoc`/`getDocs` com `limit(10)`) e `merge: true` apenas no login/salvamento, mantendo consumo muito abaixo de 50k leituras/dia e 20k escritas/dia. | P1 | CA01, CA08 |
| RNF05 | **Acessibilidade (WCAG AA):** Formulário `/login` com `<label>` explícitos, `autocomplete` (`email`, `current-password`, `new-password`), validação pós-interação, mensagens de erro em `role="alert"` e navegação completa por teclado. | P1 | CA02, CA03 |

### Dependências técnicas

- Projeto Firebase provisionado: `aulaplay-web` (Project Number `519456372933`)
- Web App registrado: `AulaPlay Web` (`appId: 1:519456372933:web:998ad65c38d8458fced8ac`)
- Banco Cloud Firestore provisionado: `projects/aulaplay-web/databases/(default)` (`edition: STANDARD`, `type: FIRESTORE_NATIVE`, `locationId: southamerica-east1`, `freeTier: true`)
- Pacotes npm a adicionar em `apps/lousa-viva/package.json`: `firebase` (Web Modular SDK v11+) e `jose` (para verificação leve de assinatura RS256 dos Firebase ID Tokens contra as chaves públicas JWKS do Google no servidor, sem exigir plano Blaze ou binários pesados) — ou `firebase-admin` caso o time prefira usar Service Account.
- Arquivos afetados na implementação:
  - `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`
  - `apps/lousa-viva/src/lib/firebase-client.ts` (singleton do Firebase App, Auth e Firestore Web SDK)
  - `apps/lousa-viva/src/lib/firebase-auth-server.ts` (verificação server-side de ID Token / sessão)
  - `apps/lousa-viva/src/components/AuthProvider.tsx` e `apps/lousa-viva/src/components/UserMenu.tsx`
  - `apps/lousa-viva/src/app/login/page.tsx` e `apps/lousa-viva/src/app/api/auth/session/route.ts`
  - `apps/lousa-viva/src/middleware.ts` e `apps/lousa-viva/src/lib/security-headers.ts`
  - `apps/lousa-viva/src/lib/{vision-ingest.ts,document-ingest.ts,ingest-service.ts}`
  - `packages/stacy-extension/src/service-worker.js` (tratar retorno `401` abrindo `/login` no AulaPlay com mensagem clara ao professor)

### Recursos necessários

- Conta Firebase autenticada (`nfgbrentano@gmail.com`) com acesso ao projeto **`aulaplay-web`**.
- Variáveis de ambiente em `apps/lousa-viva/.env.local` (e `.env.example` documentado):
  - `NEXT_PUBLIC_FIREBASE_API_KEY`
  - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (`aulaplay-web.firebaseapp.com`)
  - `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (`aulaplay-web`)
  - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
  - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` (`519456372933`)
  - `NEXT_PUBLIC_FIREBASE_APP_ID` (`1:519456372933:web:998ad65c38d8458fced8ac`)
- Habilitação dos provedores **Google** e **E-mail/Senha** no Firebase Authentication (`npx -y firebase-tools@latest deploy --only auth` ou Firebase Console) e inclusão de `localhost` + domínio de produção em **Authorized Domains**.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o projeto Firebase `aulaplay-web` no plano Spark gratuito, quando consultada a lista de bancos Firestore, então existe o banco `(default)` na região `southamerica-east1` em edição `STANDARD` com `freeTier: true` e o Web App `AulaPlay Web` ativo.
- [x] **CA02:** Dado que um professor acessa `/login`, quando conclui autenticação via **Google Sign-In** ou **E-mail/Senha**, então o sistema cria/atualiza `/teachers/{uid}` no Firestore, estabelece a sessão segura e redireciona para `/` (ou para a URL interna em `next`).
- [x] **CA03:** Dado que um professor informa senha incorreta, e-mail malformado ou fecha o popup do Google em `/login`, quando o Firebase retorna erro (`auth/invalid-credential`, `auth/popup-closed-by-user`, `auth/weak-password`), então a tela exibe mensagem amigável em PT-BR em `role="alert"` sem travar o formulário nem expor stack traces.
- [x] **CA04:** Dado que um usuário não autenticado acessa `/`, `/lobby/sess_123` ou clica em **"Sair"** no `UserMenu`, quando a navegação ocorre, então o usuário é redirecionado para `/login` e parâmetros `next` externos (ex.: `next=https://evil.com` ou `next=//evil.com`) são rejeitados voltando para `/`.
- [x] **CA05:** Dado uma requisição `POST` direta para `/api/ingest/vision`, `/api/ingest/document` ou `/api/ingest/payload` sem token Firebase válido (ou com token expirado/forjado), quando o BFF processa a chamada, então responde `401 Unauthorized` sem acionar a API do Gemini.
- [x] **CA06:** Dado as regras `firestore.rules` publicadas no banco `(default)` de `aulaplay-web`, quando o professor `uid_A` tenta ler ou gravar `/teachers/uid_B` ou qualquer requisição não autenticada tenta ler `/teachers/uid_A`, então o Firestore rejeita com `PERMISSION_DENIED`.
- [x] **CA07 (caso negativo):** Dado que um aluno no celular acessa `/j` ou `/j/482910` (QR Code/PIN) sem possuir conta no Firebase, quando entra na sala e responde às questões, então **não** é redirecionado para `/login` e **nenhum** dado pessoal do aluno é gravado no Firestore.
- [x] **CA08:** Dado que o professor autenticado gera um jogo no AulaPlay, quando o baralho é salvo em `/teachers/{uid}/decks/{deckId}`, então ele aparece na seção "Meus baralhos recentes" do próprio professor (limite de consulta `<= 10` por leitura para preservar a cota do plano Spark).

## O que a atividade não inclui

- Cadastro ou login de alunos (contas de estudantes): motivo: viola o princípio de Privacidade by Design / LGPD Escolar da spec `02-lousa-viva-spec.md` e adiciona atrito em sala de aula.
- Login via Microsoft, Apple, SMS/Telefone ou SSO institucional (SAML/OIDC): motivo: complexo demais agora e telefone/SMS exige plano Blaze; Google + E-mail/Senha cobrem o piloto escolar no plano Spark gratuito.
- Migração do Realtime de salas QR Code (`apps/lousa-realtime`) para o Firestore: motivo: outra iniciativa; o motor Realtime efêmero já funciona sem consumir cotas de leitura/escrita do Firestore Free.
- Painel administrativo multi-escola / gestão de papéis (RBAC de coordenadores e diretores): motivo: prematuro para o MVP atual.

### Considerado para o futuro (P2)

- Integração com SSO da E-Stacy (Custom Auth Token do Firebase emitido pelo backend da E-Stacy no Nível 2).
- Compartilhamento de baralhos entre professores da mesma escola (coleção pública/escolar controlada por `schoolId` via custom claims).
- Histórico pedagógico consolidado por turma no Firestore (conectado ao futuro *Add-on 3: Radar BNCC*).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Para a verificação server-side do token no Next.js (plano Spark gratuito), prefere validação stateless via **JWKS público do Google (`jose`)** (zero arquivo de Service Account, ideal para Vercel/Edge/Spark) ou **Firebase Admin SDK (`firebase-admin`)** com cookie de sessão de longa duração? | Dev / PO | Não | Implementado com `jose` verificando assinatura RS256 dos Firebase ID Tokens via JWKS público do Google + cookie `HttpOnly` renovado automaticamente no `onIdTokenChanged`. |
| D02 | Quando a extensão Chrome MV3 (`packages/stacy-extension`) enviar slides para `/api/ingest/*` e o professor ainda não estiver logado no AulaPlay, abrir automaticamente `/login` em nova aba com aviso para entrar e tentar novamente? | PO / Dev | Não | Implementado no `service-worker.js`: ao receber `401`, abre `${lousaOrigin}/login` em nova aba e preserva a fila para 1 clique em **"Tentar novamente"**. |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Verificação do projeto e banco Firestore Spark Free | manual / CLI | CA01 | Executar `firestore_list_databases` em `projects/aulaplay-web`. | Banco `(default)` listado com `locationId: southamerica-east1`, `databaseEdition: STANDARD` e `freeTier: true`. |
| CT02 | Login com Google e E-mail/Senha + gravação de perfil | integração / manual (Emulador) | CA02 | Autenticar em `/login` usando Auth Emulator (Google e E-mail/Senha) e inspecionar `/teachers/{uid}` no Firestore Emulator. | Documento criado com `uid`, `email`, `lastLoginAt` e redirecionamento para `/`. |
| CT03 | Tratamento de erros de autenticação | unit / manual | CA03 | Submeter senha incorreta, senha `< 6` caracteres e simular `auth/popup-closed-by-user`. | Mensagens claras em PT-BR exibidas em `role="alert"`; botões reabilitados sem crash. |
| CT04 | Proteção de rotas e bloqueio de open redirect | unit / integração | CA04 | Acessar `/` sem cookie de sessão e testar `/login?next=https://evil.com` e `/login?next=//evil.com`. | Acesso a `/` redireciona para `/login`; `next` externo é descartado e cai em `/`. |
| CT05 | Rejeição `401` nas APIs de ingestão sem token | integração (Vitest) | CA05 | Enviar `POST /api/ingest/vision`, `/api/ingest/document` e `/api/ingest/payload` sem token e com JWT inválido/expirado. | Todas retornam `401 Unauthorized` e o mock do Gemini não é chamado. |
| CT06 | Isolamento nas regras `firestore.rules` | integração (Rules Unit Testing / Emulador) | CA06 | Executar testes com `@firebase/rules-unit-testing`: `uid_A` lê `/teachers/uid_A` (allow), `uid_A` lê `/teachers/uid_B` (deny), anônimo lê/escreve (deny). | 100% dos casos de permissão e negação passam conforme esperado. |
| CT07 | Fluxo do aluno sem login (caso negativo) | e2e / manual | CA07 | Abrir janela anônima, acessar `/j/[pin]` com PIN ativo e responder uma questão. | Aluno entra e joga sem redirecionamento para `/login` e sem criar documentos em `/teachers`. |
| CT08 | Persistência e listagem de baralhos recentes do professor | integração | CA08 | Professor autenticado importa uma aula, retorna a `/` e verifica listagem de `/teachers/{uid}/decks`. | Baralho listado apenas para o dono com `limit(10)` e reabertura direta no Lobby. |

## URL Complementar

- Documentação técnica: `docs/specs/02-lousa-viva-spec.md`
- Projeto Firebase provisionado: `https://console.firebase.google.com/project/aulaplay-web/overview`
- Console Firestore (`southamerica-east1`): `https://console.firebase.google.com/project/aulaplay-web/firestore`
- Console Authentication (ativar provedores): `https://console.firebase.google.com/project/aulaplay-web/authentication/providers`
- Protótipo / mockup: N/A
- Discussões relacionadas: Definição de escopo com usuário (Spark Free, `southamerica-east1`, Google + E-mail/Senha exclusivo para professores)
- Referências de design: `apps/lousa-viva/src/components/LauncherClient.tsx`
- Requisitos originais: Solicitação do usuário em 2026-12-07
- Issue / PR relacionado: N/A
