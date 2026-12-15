# [FIX] Estabilização de Produção (QR Live, Extensão Chrome Spark-Free, IA em Documentos, Segurança Admin e Aulas Demo)

> **Status:** Concluída (QR Code Ao Vivo mantido desligado na UI com módulos internos preservados para uso futuro; CI/CD validado no GitHub Actions `49434962814`)
> **Autor:** Antigravity · **Revisor:** Natanael · **Criada em:** 2026-12-14 · **Atualizada em:** 2026-12-14

## Detalhes da Atividade

- **O que precisa ser feito:** Corrigir os gargalos e regressões identificados na auditoria técnica de produção (`https://aulaplay-web.web.app`) para que **todos** os fluxos já existentes funcionem de ponta a ponta no plano gratuito (**Firebase Hosting Spark + Cloud Firestore + PartyKit Free**), sem chamadas quebradas para `localhost` ou rotas `/api/*` inexistentes no export estático:
  1. **QR Code Ao Vivo (`apps/lousa-realtime` + Front-end):** publicar o servidor WebSocket em produção (`wss://...`), reconstruir o `GameDeck` no cliente quando `initialSession` for `null` no export estático, prevenir colisão de PIN no Firestore e adaptar a grade de distribuição para questões de 2 alternativas (V/F).
  2. **Extensão Chrome 100% compatível com produção estática (`packages/stacy-extension`):** alterar a origem padrão para `https://aulaplay-web.web.app` e substituir chamadas a `/api/ingest/{vision,document,payload}` por handoff seguro para `/launch` no modo estático.
  3. **IA Gemini também para documentos/texto no modo estático:** permitir que `.pptx`, `.pdf` com texto, texto colado e payloads da extensão usem a chave Gemini ativa do professor em `/aiKeys` quando o extrator determinístico não atingir `targetCount`.
  4. **Segurança real de professores inativos (`/admin` + `firestore.rules`):** bloquear acesso e leitura de `/aiKeys` para professores marcados com `active: false` e impedir auto-reativação via cliente.
  5. **Consistência de UI e CI/CD:** restaurar a vitrine de **Aulas Demo** (`DEMO_LESSONS`) na página inicial, corrigir a especificidade de `.pointer-fine-only` em `globals.css` e configurar o deploy automático no GitHub Actions.
- **Problema e evidência (auditoria executada em 2026-12-14):**
  1. `apps/lousa-viva/.env.local` e `apps/lousa-viva/out/_next/static/chunks/app/lobby/[sessionId]/page-*.js` compilam `NEXT_PUBLIC_REALTIME_WS_URL=ws://127.0.0.1:1999`, impossibilitando que celulares em `/j/<pin>` conectem à sala a partir de `https://aulaplay-web.web.app`.
  2. `QrLiveArenaClient.tsx:63-70` depende de `initialSession` (sempre `null` em `NEXT_STATIC_EXPORT=true`) para montar o `deck` no `HOST_INIT_ROOM`, e `QrLiveArenaClient.tsx:259` renderiza fixo `A–D` mesmo para questões de 2 opções.
  3. `LobbyClient.tsx:248-264` gera PIN aleatório sem checar `lookupPublicRoom(pin)` antes do `setDoc` em `/publicRooms/{pin}`, podendo causar `PERMISSION_DENIED` em colisão com sala de outro professor (`firestore.rules:439`).
  4. `packages/stacy-extension/src/popup/popup.js:1` e `service-worker.js:21` usam `DEFAULT_LOUSA_ORIGIN = "http://localhost:3000"`, e `service-worker.js:146-298` envia capturas visuais, PDFs/Google Slides e payloads > 240 KB para `/api/ingest/*` — rotas removidas por `build-static.mjs` no Firebase Hosting Spark (`404`).
  5. `LauncherClient.tsx:384-450` e `client-ingest.ts:138-153` só consultam `getActiveAiKeyForTeacher` quando `selectedImages.length > 0`, deixando `.pptx`, `.pdf` textual, texto e extensão restritos ao fallback local determinístico.
  6. `AdminClient.tsx:137-148` grava `active: false` em `/teachers/{uid}`, mas nem `AuthProvider.tsx`, nem `LoginClient.tsx`, nem `firestore.rules` validam `active != false`; além disso, `firestore.rules:379` não protege `active` contra alteração pelo próprio dono.
  7. `STATIC_VISION_GUIDANCE_MESSAGE` (`client-ingest.ts:28`) cita *"Aulas Demo abaixo"*, mas `DEMO_LESSONS` (`src/data/demo-lessons.ts`) não está renderizado em `LauncherClient.tsx`; `globals.css:448-451` usa `display: initial` em `.pointer-fine-only`, sobrescrevendo `inline-flex` no bookmarklet (`LauncherClient.tsx:1111`); e `.github/workflows/firebase-deploy.yml` falhou no deploy por ausência do secret `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB`.
- **Impacto de não fazer:** Professores em produção ficam sem o modo celular (QR Code Ao Vivo), a extensão Chrome quebra em capturas visuais/Google Slides/PDF contra `aulaplay-web.web.app`, documentos enviados geram quizzes pobres mesmo com chave Gemini configurada e contas desativadas no `/admin` mantêm acesso completo às chaves de IA.
- **Para quem é destinado:** Professores usando `https://aulaplay-web.web.app` e a extensão Chrome em sala de aula, alunos entrando via `/j/<pin>` e administradores gerenciando contas e chaves em `/admin`.
- **História de usuário:** Como professor ou administrador usando o AulaPlay em produção, quero que o modo QR Code Ao Vivo, a extensão Chrome, a geração com IA em documentos, as Aulas Demo e a desativação de contas funcionem de forma confiável sem depender de servidores locais.
- **Como saberemos que deu certo:**
  - `100%` das salas QR Code Ao Vivo criadas em `https://aulaplay-web.web.app` conectam via `wss://` em dispositivo móvel externo sem erro de console nem colisão de PIN.
  - `100%` das capturas da extensão Chrome (1 clique, HUD multi-slide, Google Slides, PDF e páginas web) abrem e processam no `/launch` em `https://aulaplay-web.web.app` com `0` erros `404` em `/api/*`.
  - Documentos `.pptx`, `.pdf` textual e textos sem questões prontas geram perguntas via Gemini quando o professor possui chave ativa em `/aiKeys`.
  - Professores marcados como `active: false` no `/admin` têm leitura de `/aiKeys` e login bloqueados (`PERMISSION_DENIED` / redirecionamento com aviso).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Publicação e correção do fluxo QR Code Ao Vivo:** configurar `NEXT_PUBLIC_REALTIME_WS_URL` apontando para o servidor `apps/lousa-realtime` publicado (`wss://...`); atualizar `QrLiveArenaClient.tsx` para reconstruir `GameDeck` via `loadMatchState(sessionId)` (e fallback no Firestore via `loadTeacherSession`) quando `initialSession` for `null`, e renderizar apenas as alternativas presentes na questão (`2` em V/F ou `4` em múltipla escolha); em `LobbyClient.tsx`, checar disponibilidade via `lookupPublicRoom(pin)` com até 10 tentativas antes de gravar `/publicRooms/{pin}`. | P0 | CA01, CA02 |
| RF02 | **Extensão Chrome 100% compatível com Firebase Hosting Spark:** atualizar `DEFAULT_LOUSA_ORIGIN` para `"https://aulaplay-web.web.app"` em `popup.js` e `service-worker.js`; quando o destino não expuser BFF `/api/*` (ou sempre que for modo estático), substituir os uploads para `/api/ingest/{vision,document,payload}` por handoff direto para a aba `/launch` via `chrome.storage` + injeção/ponte `window.postMessage` (mantendo fallback `/api/*` se BFF estiver configurado) e regerar `apps/lousa-viva/public/downloads/stacy-lousa-extension.zip`. | P0 | CA03, CA04 |
| RF03 | **Extração com Gemini para documentos e texto no cliente:** estender `client-ingest.ts` e `LauncherClient.tsx` / `LaunchClient.tsx` para que, ao importar `.pptx`, `.pdf` textual, texto colado ou payload vindo da extensão sem atingir `targetCount` nas camadas determinísticas 1 e 2, o cliente verifique `getActiveAiKeyForTeacher(user.uid)` e invoque a geração textual do Gemini (`generateContent`) mantendo fallback automático para `buildLocalFallbackQuestions` caso não haja chave ativa ou a API falhe. | P0 | CA05 |
| RF04 | **Bloqueio efetivo de professores desativados (`active: false`):** atualizar `firestore.rules` (via subagente `firestore-rules-author`) para impedir que o professor edite seus campos `active`/`createdBy` e bloquear `get`/`list` em `/aiKeys` e criação/escrita em `/teachers/{uid}/{decks,sessions}` e `/publicRooms` quando `teachers/{uid}.active == false`; atualizar `AuthProvider.tsx` / `LoginClient.tsx` para detectar `active === false`, encerrar a sessão e exibir aviso claro. | P0 | CA06, CA07 |
| RF05 | **Vitrine de Aulas Demo na Home + correção CSS do Bookmarklet:** renderizar os cartões de `DEMO_LESSONS` (`src/data/demo-lessons.ts`) em `LauncherClient.tsx` com botão de abertura em 1 clique no Lobby (compatível com `STATIC_VISION_GUIDANCE_MESSAGE`), e substituir `display: initial` por `display: inline-flex` (ou remover conflito de especificidade com `inline-flex`) na classe `.pointer-fine-only` em `globals.css`. | P1 | CA08 |
| RF06 | **Automação completa de CI/CD no GitHub Actions:** documentar e configurar os secrets/variables no repositório `nfbrentano/AulaPlay` (`FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB`, `NEXT_PUBLIC_REALTIME_WS_URL` e variáveis públicas do Firebase), validando que push em `main` publica Hosting, Firestore Rules e Indexes sem intervenção manual. | P1 | CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Zero custo de infraestrutura fixa (Spark + Free Tiers):** manter o front-end 100% estático no Firebase Hosting Spark e o servidor WebSocket no tier gratuito do PartyKit/Cloudflare Workers, sem exigir plano Blaze ou servidor Node pago. | P0 | CA01, CA03, CA09 |
| RNF02 | **Zero segredos no bundle e integridade de regras:** `scan-static-secrets.mjs` deve retornar `0` vazamentos em `apps/lousa-viva/out`, e nenhuma regra em `firestore.rules` pode abrir leitura/escrita sem validação de `active != false` e propriedade. | P0 | CA06, CA07, CA09 |
| RNF03 | **Resiliência e latência de ingestão:** geração via Gemini em documentos no cliente com timeout máximo de `30s`, truncamento seguro de contexto dentro dos limites de payload e fallback determinístico imediato em caso de erro/offline. | P1 | CA05 |
| RNF04 | **Qualidade de código e cobertura automatizada:** `pnpm -r typecheck`, `pnpm -r lint` (`0` erros, eliminando também os 2 warnings de `exhaustive-deps` se tocados os arquivos), `pnpm -r test` e `build:static` devem passar integralmente. | P0 | CA01–CA09 |

### Dependências técnicas

- Subagente obrigatório **`firestore-rules-author`** para qualquer alteração em `firestore.rules`.
- Conta PartyKit (`npx partykit deploy` em `apps/lousa-realtime`) para provisionamento da URL `wss://` de produção.
- Arquivos impactados:
  - `apps/lousa-viva/.env.local` e `.github/workflows/firebase-deploy.yml`
  - `apps/lousa-viva/src/components/{QrLiveArenaClient.tsx,LobbyClient.tsx,LauncherClient.tsx,LaunchClient.tsx,AuthProvider.tsx,LoginClient.tsx}`
  - `apps/lousa-viva/src/lib/{client-ingest.ts,teacher-firestore.ts}`
  - `apps/lousa-viva/src/app/globals.css`
  - `packages/stacy-extension/src/{popup/popup.js,service-worker.js,content/*}` + `packages/stacy-connector/scripts/build-extension.mjs` + `apps/lousa-viva/public/downloads/stacy-lousa-extension.zip`
  - `firestore.rules`

### Recursos necessários

- Acesso ao repositório GitHub `nfbrentano/AulaPlay` (**Settings → Secrets and variables → Actions**) para cadastrar `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB` e `NEXT_PUBLIC_REALTIME_WS_URL`.
- Autenticação local/CI no PartyKit para publicar `apps/lousa-realtime`.

## Critérios de Aceitação / Entregas

- [x] **CA01 (escopo revisado · Zero-Celular em produção):** Plataforma hospedada PartyKit foi encerrada em 23/10/2026; por decisão do usuário em 14/12/2026, o botão **QR Code Ao Vivo (Celulares)** no Lobby, o card **Entrar como Aluno** na Home, o link no Login e o fluxo ativo em `/j` / `/play?mode=qr_live` foram removidos/ocultados da interface para operar 100% sem servidor WebSocket, mantendo os helpers e testes internos preservados. *(Nota: sem `ws://127.0.0.1:1999` em rotas ativas de UI)*
- [x] **CA02:** Dado que já existe uma sala ativa em `/publicRooms/<pin>` pertencente a outro professor, quando um segundo professor gera uma sala QR Code, então o `LobbyClient` detecta a ocupação via `lookupPublicRoom` e sorteia outro PIN livre antes de chamar `publishPublicRoom`, evitando erro `PERMISSION_DENIED`.
- [x] **CA03:** Dado que a extensão Chrome (`aulaplay-extension.zip`) está recém-instalada com configurações padrão, quando o usuário abre o popup, então o destino padrão exibido é `https://aulaplay-web.web.app` e não `http://localhost:3000`.
- [x] **CA04:** Dado que o professor usa a extensão Chrome apontando para `https://aulaplay-web.web.app` e aciona **Capturar Slide Atual com IA**, **Capturador Multi-Slide**, **PDF** ou **Google Slides**, quando a extensão envia os dados para o AulaPlay, então o handoff ocorre via `/launch` no navegador sem fazer requisições `POST` que resultem em `404` nas rotas `/api/*`. *(Implementado, empacotado em `stacy-lousa-extension.zip` e coberto por testes unitários; validar manualmente na extensão instalada após deploy)*
- [x] **CA05:** Dado um professor autenticado com chave Gemini ativa em `/aiKeys`, quando envia um `.pptx`, `.pdf` com texto ou texto colado sem perguntas A/B/C/D pré-formatadas, então o cliente gera as questões via Gemini respeitando `targetCount`; e caso não haja chave ativa ou a API falhe, então faz fallback automático para `buildLocalFallbackQuestions` com aviso não-bloqueante.
- [x] **CA06:** Dado que um administrador desativa um professor em `/admin` (`active: false`), quando esse professor tenta fazer login ou permanecer logado em `https://aulaplay-web.web.app`, então a sessão é encerrada com mensagem explícita de conta desativada e o acesso às coleções `/aiKeys` e `/teachers/{uid}/decks` é bloqueado nas `firestore.rules`.
- [x] **CA07 (caso negativo de segurança):** Dado um professor com `active: false` tentando enviar `updateDoc` direto no console do navegador para alterar `active: true` em `/teachers/{uid}` ou ler `/aiKeys`, quando a requisição chega ao Firestore, então o servidor rejeita com `PERMISSION_DENIED`. *(Validado contra `cloud-firestore-emulator-v1.22.0.jar` com `10/10` asserções e HTTP `403 PERMISSION_DENIED`; `firestore.rules` e índices já publicados no projeto `aulaplay-web`)*
- [x] **CA08:** Dado qualquer visitante ou professor na página inicial (`/`), quando visualiza a tela, então a seção **Aulas Demo** (`DEMO_LESSONS`) está acessível para abrir uma partida em 1 clique, e o link `.pointer-fine-only` mantém `display: inline-flex` em ponteiro fino e fica oculto em `pointer: coarse`.
- [x] **CA09:** Dado um push na branch `main` após configuração do secret no GitHub, quando o workflow `.github/workflows/firebase-deploy.yml` executa, então `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs` e `firebase deploy` concluem com exit code `0`. *(Validado em 15/12/2026 na execução `49434962814` do GitHub Actions em `1m36s` após cadastro de `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB`, `NEXT_PUBLIC_FIREBASE_API_KEY` e roles IAM na Service Account; `NEXT_PUBLIC_REALTIME_WS_URL` mantida sem definição enquanto o QR Code Ao Vivo segue desligado)*

## O que a atividade não inclui

- Criação de novas telas pedagógicas (histórico de partidas `/history`, editor completo de baralhos, compartilhamento entre professores): motivo: escopo tratado em especificação separada (`SDD/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md`) para evitar mistura de correções P0 com novas features P1.
- Migração da chamada Gemini para proxy backend pago (Cloud Run / Cloud Functions Blaze): motivo: manter operação 100% gratuita no plano Spark neste momento.

### Considerado para o futuro (P2)

- Proxy leve gratuito (ex.: Cloudflare Worker + verificação de Firebase ID Token / App Check) para remover a leitura da `apiKey` Gemini pelo navegador do professor.
- Suite E2E automatizada com Playwright cobrindo fluxo completo Lobby → Arena / QR Live → Results em desktop e mobile emulado.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta |
|---|--------|-----------------------------|-------------|----------|
| D01 | Qual conta/projeto PartyKit será usado para hospedar `apps/lousa-realtime` em produção? | PO / Dev | Não | PartyKit hospedado encerrou em 23/10/2026. Resolvido em 14–15/12/2026: manter o modo QR Code Ao Vivo desligado na interface por enquanto e operar no modo Zero-Celular, preservando os módulos internos (`apps/lousa-realtime`, `/publicRooms`, `QrLiveArenaClient.tsx`) para eventual migração futura. |
| D02 | O secret `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB` será cadastrado no GitHub nesta entrega ou manteremos deploy manual via Firebase CLI temporariamente? | PO / Dev | Não | Resolvido em 15/12/2026: `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB` (Secret), `NEXT_PUBLIC_FIREBASE_API_KEY` (Variable) e roles IAM de deploy configurados no repositório `nfbrentano/AulaPlay`; workflow `49434962814` concluído com sucesso. |

## Sugestões de casos de teste

| # | Cenário | Tipo | Cobre | Passos | Resultado esperado |
|---|---------|------|-------|--------|--------------------|
| CT01 | QR Live em build estático com `initialSession === null` e questões V/F | unit / integração | CA01 | Mockar `loadMatchState` e WebSocket no `QrLiveArenaClient` com `initialSession={null}` e questão `true_false`; simular `open` e `HOST_STATE_SYNC`. | `HOST_INIT_ROOM` é enviado com o deck local e apenas 2 blocos (`A`, `B`) aparecem na distribuição. |
| CT02 | Evitar colisão de PIN em `/publicRooms/{pin}` | unit | CA02 | Mockar `lookupPublicRoom` retornando sala existente nas 2 primeiras tentativas e `null` na 3ª ao selecionar `qr_live` no `LobbyClient`. | `publishPublicRoom` é chamado apenas com o 3º PIN livre, sem sobrescrever sala alheia. |
| CT03 | Extensão Chrome padrão produção + handoff sem `/api/*` | unit / manual | CA03, CA04 | Inspecionar `DEFAULT_LOUSA_ORIGIN` e testar envio de captura visual e payload grande da extensão para `https://aulaplay-web.web.app`. | Origem padrão é `https://aulaplay-web.web.app`; nenhuma chamada retorna `404` em `/api/ingest/*`. |
| CT04 | Geração Gemini em `.pptx` / texto + fallback determinístico | unit | CA05 | Chamar fluxo de ingestão textual/PPTX com mock da API Gemini (sucesso e erro `500`/sem chave). | Com chave ativa usa Gemini para completar `targetCount`; sem chave ou em erro cai no fallback local sem travar. |
| CT05 | Regras e UI para professor desativado (`active: false`) | unit / Firestore rules | CA06, CA07 | Testar `firestore.rules` (emulador/unit) e `AuthProvider` com usuário `active: false` tentando ler `/aiKeys` ou atualizar `active: true`. | Firestore retorna `PERMISSION_DENIED` e UI desconecta exibindo mensagem de conta desativada. |
| CT06 | Aulas Demo na Home, CSS `.pointer-fine-only` e pipeline completo | unit / CI | CA08, CA09 | Renderizar/inspecionar `LauncherClient`, `globals.css` e rodar `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`. | Cartões Demo abrem `/lobby/<id>`, `.pointer-fine-only` preserva `inline-flex` e todos os comandos passam com exit `0`. |

## URL Complementar

- Documentação técnica / SDDs relacionados:
  - [SDD/2026-12-14_publicacao-gratuita-google-firebase-e-ci-github.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/2026-12-14_publicacao-gratuita-google-firebase-e-ci-github.md)
  - [SDD/2026-12-14_fix-processamento-imagens-gemini-producao.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/2026-12-14_fix-processamento-imagens-gemini-producao.md)
  - [SDD/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/SDD/2026-12-14_evolucao-pedagogica-historico-edicao-e-arena.md)
- Protótipo / mockup: N/A
- Discussões relacionadas: Validação técnica executada em 2026-12-14 sobre o build em produção (`https://aulaplay-web.web.app`).
- Referências de design: `SDD/DONE/2026-12-07_login-firebase-e-firestore-free.md`
- Requisitos originais: Apontamentos da validação da ferramenta em 2026-12-14.
- Issue / PR relacionado: N/A
