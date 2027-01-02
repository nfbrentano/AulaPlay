# [FEAT] Proxy de IA no servidor, cotas rígidas por escola e exclusão completa de conta

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-29 · **Atualizada em:** 2027-01-01
> **Nota de conclusão:** implementada e testada localmente, mas **não ativa em produção** (projeto sem Blaze em 2027-01-01). O app segue lendo a chave direto do banco; ver [publicação sem a IA no servidor](../2027-01-01_chore-publicar-sem-ia-no-servidor.md).

## Detalhes da Atividade

- **O que precisa ser feito:** Evoluir a infraestrutura do AulaPlay na Fase 2 (ao migrar do plano Firebase Spark Free para plano com backend serverless ativo — Cloud Functions v2 / Cloud Run) para: (1) intermediar todas as chamadas de IA (Gemini e NVIDIA NIM) no servidor sem jamais entregar `apiKey` ao navegador do professor; (2) gravar o consumo `/aiUsage` exclusivamente pelo servidor com opção de bloqueio real (*hard cap*) mensal por escola; (3) executar exclusão definitiva e recursiva de contas de professores (`CT17`) limpando subcoleções e anonimizando publicações na Biblioteca da Escola; e (4) limpar periodicamente salas `/liveRooms/{pin}` expiradas e suas subcoleções.
- **Problema e evidência:**
  1. **Exposição de chaves de IA no cliente (`firestore.rules:1550-1572`, `admin-firestore.ts:1212-1313`):** Na Fase 1 (build estático Spark Free), professores autenticados possuem permissão `get`/`list` nos documentos `/aiKeys/{keyId}` do seu escopo para chamar a API do Gemini direto do navegador. Um usuário autenticado pode inspecionar o tráfego de rede e copiar a chave da escola para uso externo.
  2. **Contabilização de consumo confiando no navegador (`ai-usage-firestore.ts:153-213`):** Como `/aiUsage` é gravado pelo cliente (`AiUsageTracker`), é possível omitir registros (bloqueando requisições ao Firestore) ou forjar consumo artificial, e `monthlyAiLimitUses` funciona apenas como alerta visual no `/admin` sem interromper abusos.
  3. **Inoperância de chaves `nvidia_nim` no Hosting estático (`client-ingest.ts:1310-1315`, `firebase.json:48`):** O build estático remove `/api/ai-proxy`, deixando chaves NVIDIA NIM inutilizáveis em produção; além disso, `/api/ai-proxy` no modo Node não exige autenticação quando `body.apiKey` é enviada.
  4. **Exclusão de conta bloqueada e incompleta (`functions/src/invite-core.ts:669-695`, `CT17`):** Com Cloud Functions desabilitada no plano gratuito, `deleteTeacherAccount` retorna HTTP 403; e mesmo no código atual da função, a remoção apaga apenas `auth.deleteUser(uid)` e `/teachers/{uid}`, deixando subcoleções (`decks`, `sessions`, `preferences`) órfãs e não executando atomicamente a anonimização de autor em `/removedAuthors/{uid}` e nas publicações das escolas.
- **Impacto de não fazer:** Impossibilidade de oferecer garantias contratuais B2B/B2G de proteção de chaves corporativas, controle rígido de orçamento mensal de IA por escola, failover multi-provedor (Gemini ↔ NVIDIA NIM) em produção e atendimento integral de pedidos de exclusão definitiva de conta (LGPD) sem resíduos no banco.
- **Para quem é destinado:** Administradores da plataforma, gestores escolares (contratos B2B/B2G) e professores autenticados.
- **História de usuário:** Como administrador da plataforma em ambiente escolar B2B/B2G, quero que as chaves de IA fiquem restritas ao servidor com teto real configurável por escola e que a exclusão de contas e salas expiradas limpe todos os dados vinculados automaticamente, para garantir segurança financeira, operacional e conformidade LGPD.
- **Como saberemos que deu certo:**
  - `0` chaves `apiKey` trafegando para navegadores de professores (`allow get, list: if isAdmin()` — ou somente escrita/metadados mascarados no `/admin`);
  - `100%` dos registros em `/aiUsage` gravados via Admin SDK no servidor, com bloqueio HTTP `429` (`quota_exceeded`) quando uma escola com bloqueio rígido ativo atingir `100%` do limite mensal;
  - `100%` das subcoleções do professor (`decks`, `sessions`, `preferences`) removidas e publicações da escola anonimizadas ao executar `deleteTeacherAccount`;
  - Chaves `gemini` e `nvidia_nim` funcionando de forma transparente em produção sob a `Content-Security-Policy` de `firebase.json`.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Criar endpoint serverless autenticado (`aiGenerateProxy`, Cloud Functions v2 / Cloud Run) que valida o Firebase ID Token do professor ativo, resolve a chave de IA aplicável (`teacher`, `school` ou `all_teachers`) via Admin SDK no servidor e executa chamadas para Gemini (texto, embeddings e visão) e NVIDIA NIM sem expor `apiKey` ao cliente | P0 | CA01, CA02 |
| RF02 | Atualizar `firestore.rules` para remover leitura (`get`/`list`) de professores não-administradores na coleção `/aiKeys` e remover criação (`create`) de clientes em `/aiUsage`, mantendo `/aiKeys` acessível apenas a administradores (com máscara do segredo na listagem de UI) | P0 | CA01, CA03 |
| RF03 | Registrar cada uso de IA diretamente pelo servidor em `/aiUsage/{usageId}` (com `inputTokens` e `outputTokens` reais retornados pelo provedor) e adicionar na escola (`/schools/{schoolId}`) a flag opcional `enforceMonthlyAiHardLimit: boolean` (padrão `false` = apenas alerta; `true` = bloqueia novas gerações ao atingir `100%` de `monthlyAiLimitUses`) | P0 | CA03, CA04 |
| RF04 | Suportar failover opcional no servidor: quando a chave primária da escola/plataforma retornar erro transitório (`429`/`503`) e houver chave secundária de reserva vinculada ao mesmo escopo (ex.: Gemini -> NVIDIA NIM), tentar automaticamente o provedor reserva registrando o provedor efetivamente utilizado | P1 | CA05 |
| RF05 | Expandir `deleteTeacherAccount` em `functions/src/invite-core.ts` e `functions/src/index.ts` para: (a) apagar em lotes paginados `/teachers/{uid}/decks`, `/teachers/{uid}/sessions` e `/teachers/{uid}/preferences`; (b) gravar `/removedAuthors/{uid}`; (c) limpar `authorName` / `originalAuthorName` nas publicações das escolas vinculadas; e (d) remover `/teachers/{uid}` e o usuário no Firebase Auth | P0 | CA06 |
| RF06 | Criar rotina agendada (`cleanupExpiredLiveRooms`, 1x ao dia) para remover documentos `/liveRooms/{pin}` e `/publicRooms/{pin}` com `expiresAt < now` junto de suas subcoleções (`players`, `answers`, `secrets`, `hackRequests`, `events`) | P1 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Latência adicional introduzida pelo proxy serverless `< 250ms` (p95, excluindo tempo do provedor de IA) na mesma região (`us-central1` / `southamerica-east1`) | P0 | CA02 |
| RNF02 | Payload máximo aceito no proxy de IA limitado a `10 MB` para ingestão multimodal (imagens redimensionadas no cliente) e `256 KB` para prompts textuais, com rate-limit por `uid` configurável | P0 | CA02, CA08 |
| RNF03 | `Content-Security-Policy` em `firebase.json` deve permitir `connect-src` apenas para os domínios oficiais do Firebase/Cloud Run (`https://*.cloudfunctions.net`, `https://*.a.run.app`), sem abrir `connect-src *` | P0 | CA02 |

### Dependências técnicas

- Projeto Firebase `aulaplay-web` atualizado para plano Blaze (com orçamento e alertas de faturamento configurados no Google Cloud Console).
- `functions/src/index.ts`, `functions/src/invite-core.ts`, `firestore.rules`, `firebase.json`, `.github/workflows/firebase-deploy.yml`.
- `apps/lousa-viva/src/lib/client-ingest.ts`, `admin-firestore.ts`, `ai-usage-firestore.ts`, `schools-firestore.ts`.

### Recursos necessários

- Habilitação das APIs Cloud Functions v2, Cloud Build e Cloud Scheduler no projeto `aulaplay-web`.
- Atualização da Service Account `FIREBASE_SERVICE_ACCOUNT_AULAPLAY_WEB` no GitHub Actions com permissões de deploy de Functions (`cloudfunctions.developer` e `iam.serviceAccountUser`).

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um professor ativo autenticado (não-admin), quando tentar executar `getDoc` ou `getDocs` diretamente na coleção `/aiKeys` pelo cliente Firebase, então o Firestore nega a leitura com `permission-denied` e nenhuma chave `apiKey` aparece nas respostas HTTP do navegador.
- [x] **CA02:** Dado uma escola com chave ativa `gemini` ou `nvidia_nim`, quando o professor importa texto, arquivo, imagens, regenera questão, traduz baralho ou gera reforço no app publicado no Firebase Hosting, então a chamada ocorre via `aiGenerateProxy` com token Firebase válido, respeitando a CSP e retornando as perguntas geradas.
- [x] **CA03:** Dado uma chamada de IA concluída pelo `aiGenerateProxy`, quando o provedor responde com sucesso, então o próprio servidor grava 1 registro imutável em `/aiUsage/{usageId}`, e qualquer tentativa de escrita direta em `/aiUsage` a partir do navegador é recusada com `permission-denied`.
- [x] **CA04:** Dado uma escola configurada com `monthlyAiLimitUses = 100` e `enforceMonthlyAiHardLimit = true`, quando a escola já acumulou `100` usos no mês vigente e um professor tenta uma nova geração com IA, então o proxy recusa a requisição com erro amigável de limite mensal atingido sem chamar o provedor externo (enquanto a extração determinística sem IA continua funcionando normalmente).
- [x] **CA05:** Dado uma escola com chave primária Gemini e chave reserva NVIDIA NIM configuradas para failover, quando a chamada textual ao Gemini falha com HTTP `429` ou `503`, então o proxy tenta automaticamente a chave reserva e registra o consumo no modelo efetivamente utilizado.
- [x] **CA06:** Dado um professor com baralhos salvos, histórico de sessões, preferências e jogos publicados na Biblioteca da Escola, quando o administrador executa a exclusão definitiva da conta no `/admin`, então o usuário é removido do Firebase Auth, `/teachers/{uid}` e todas as suas subcoleções são apagadas, `/removedAuthors/{uid}` é registrado e seu nome é limpo nas publicações da escola.
- [x] **CA07:** Dado salas `/liveRooms/{pin}` abandonadas com `expiresAt` vencido há mais de 1 hora, quando a rotina agendada diária executa, então o documento da sala e todas as suas 5 subcoleções são removidos em lotes sem afetar salas ativas.
- [x] **CA08:** Dado uma requisição sem `Authorization: Bearer <idToken>` válido (ou de professor com `active == false`), quando enviada ao `aiGenerateProxy`, então o servidor responde HTTP `401` ou `403` antes de processar o corpo de IA.

## O que a atividade não inclui

- Cobrança financeira / gateway de pagamento (Stripe/PIX) integrado ao app: motivo: comercialização B2B/B2G atual é gerida por contrato administrativo fora do app.
- Armazenamento do conteúdo bruto dos slides dos professores no servidor durante chamadas de IA: motivo: privacidade e minimização de dados (o texto é processado apenas em memória efêmera para montar o prompt e descartado).

### Considerado para o futuro (P2)

- Envio automático de e-mail/notificação ao administrador e coordenador da escola quando o consumo mensal cruzar `80%` e `100%`.
- Suporte a provedores adicionais compatíveis com OpenAI API (ex.: Vertex AI com Service Account dedicada por cliente B2G sem API key estática).

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O bloqueio rígido ao atingir 100% (`enforceMonthlyAiHardLimit`) deve vir desligado por padrão nas escolas existentes para manter o comportamento atual de apenas alerta? | PO | Não | `false` por padrão (opt-in por escola na aba Escolas do `/admin`). | 2027-01-01 |
| D02 | Qual região padrão usar nas Cloud Functions v2 (`us-central1` para manter paridade com as callables atuais de convite ou `southamerica-east1` para menor latência no Brasil)? | dev / PO | Sim | `us-central1` (mantém paridade com as callables atuais). | 2027-01-01 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Bloqueio de leitura direta de `/aiKeys` e escrita direta de `/aiUsage` por professor no emulador | integração | CA01, CA03 | Rodar suíte do emulador de `firestore.rules` tentando `get`/`list` em `/aiKeys` e `create` em `/aiUsage` como professor ativo | Todas as tentativas diretas retornam `permission-denied`; admin mantém gestão de `/aiKeys` e leitura de `/aiUsage` |
| CT02 | Geração via `aiGenerateProxy` com chaves Gemini e NVIDIA NIM e rejeição de não autenticados | unit / integração | CA02, CA03, CA08 | Invocar handler com token válido, token expirado e professor `active: false` | Token inválido/inativo recebe `401`/`403`; professor ativo recebe JSON válido sem `apiKey` na resposta e 1 doc criado em `/aiUsage` |
| CT03 | Hard cap mensal por escola (`enforceMonthlyAiHardLimit`) | unit | CA04 | Simular escola com `100/100` usos no mês com flag `true` vs `false` | Com `true`, retorna `429` sem chamar Gemini/NVIDIA; com `false`, permite a geração e mantém alerta no painel |
| CT04 | Failover automático Gemini -> NVIDIA NIM em erro `429`/`503` | unit | CA05 | Mockar falha `429` no Gemini com chave reserva NVIDIA ativa para a mesma escola | Resposta entregue pela reserva em 1 chamada do cliente e `/aiUsage` gravado com `provider: "nvidia_nim"` |
| CT05 | Exclusão recursiva completa de professor e anonimização na Biblioteca | integração | CA06 | Criar professor com `decks`, `sessions`, `preferences` e publicação em escola; executar `deleteTeacherAccountCore` | `0` documentos restantes em `/teachers/{uid}` e subcoleções, `/removedAuthors/{uid}` criado e `authorName: null` na publicação |
| CT06 | Limpeza agendada de salas expiradas e subcoleções | unit / integração | CA07 | Criar 1 sala vencida (com `players` e `answers`) e 1 sala ativa; rodar `cleanupExpiredLiveRooms` | Sala vencida e suas subcoleções são apagadas; sala ativa permanece intacta |

## URL Complementar

- Documentação técnica: `docs/deploy-producao.md`
- Protótipo / mockup: N/A (evolução de backend + toggle em `/admin`)
- Discussões relacionadas: Auditoria de segurança (itens S2, S3, T2 e T3)
- Referências de design: `docs/design-system.md`
- Requisitos originais: `SDD/DONE/2026-12-24_feat-chave-de-ia-por-escola.md` (seção "Considerado para o futuro — Segunda fase") e `SDD/DONE/2026-12-17_roteador-ia-proxy-nvidia-nim-e-gemini.md`
- Issue / PR relacionado: A preencher ao abrir PR
