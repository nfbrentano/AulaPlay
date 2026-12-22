# [FEAT] Convite e Conclusão de Cadastro de Professor por E-mail

> **Status:** Concluído
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-22

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir criar uma conta de professor informando apenas o **e-mail** (tanto pelo painel `/admin` quanto por script CLI acionável via agente), disparando automaticamente um **e-mail oficial com link de conclusão de cadastro**. Ao clicar no link recebido, o usuário acessa uma tela dedicada para informar seu **Nome** e definir sua **Senha**, concluindo o cadastro e entrando autenticado no AulaPlay sem que o administrador precise inventar ou compartilhar uma senha provisória.
- **Problema e evidência:** Hoje o cadastro administrativo em `/admin` (`createTeacherAccountAsAdmin`) exige que o administrador defina manualmente nome e senha inicial (ou gere uma senha aleatória por script), compartilhando credenciais por fora e obrigando o professor a usar ou redefinir uma senha gerada por terceiros.
- **Impacto de não fazer:** O administrador continua precisando criar e trafegar senhas manualmente para cada novo professor convidado, aumentando o atrito de onboarding e o risco de compartilhamento inseguro de senhas.
- **Para quem é destinado:** Administradores da plataforma (que cadastram novos docentes via `/admin` ou solicitam via agente com apenas o e-mail) e novos professores convidados.
- **História de usuário:** Como administrador, quero informar apenas o e-mail de um novo professor para que sua conta seja pré-criada e ele receba um link no e-mail onde preenche o próprio nome e senha, concluindo o acesso com autonomia e segurança.
- **Como saberemos que deu certo:** Criação do convite exige apenas `1` campo (`email`) e `≤ 2 cliques` no `/admin` (ou `1` comando CLI); professor conclui nome + senha pelo link recebido em `< 1 min`; `0` senhas trafegadas em texto claro; `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs` passam com `0` erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | **Modo "Convidar por e-mail" em `/admin` e função em `admin-firestore.ts`:** adicionar opção de criação por convite informando apenas `email` (mantendo opcionalmente o modo atual com nome + senha). A função cria a conta no Firebase Auth com segredo temporário aleatório descartado em memória, cria `/teachers/{uid}` com `onboardingCompleted: false` (e `invitedAt`), e dispara o e-mail com link de conclusão de cadastro. | P0 | CA01, CA04 |
| RF02 | **Script CLI / utilitário administrativo reproduzível:** disponibilizar comando/script em `apps/lousa-viva/scripts/` (sem hardcode de segredos) que receba `--email <email>` e execute o mesmo fluxo de pré-criação + envio do link de cadastro para uso direto quando o administrador solicitar a criação via agente. | P0 | CA01 |
| RF03 | **Envio de link seguro de conclusão de cadastro:** utilizar mecanismo nativo do Firebase Auth compatível com Firebase Spark/Hosting estático (ex.: Email Link `sendSignInLinkToEmail` com `ActionCodeSettings` apontando para `/concluir-cadastro`, ou custom Action URL com `sendPasswordResetEmail` + `oobCode` — ver `D01`), permitindo que o link redirecione o professor para a tela do AulaPlay com segurança. | P0 | CA01, CA02, CA03 |
| RF04 | **Tela `/concluir-cadastro` (static-export friendly):** nova rota em `apps/lousa-viva/src/app/concluir-cadastro/page.tsx` que valida o link/código recebido, exibe formulário acessível com campos **Nome completo** (obrigatório, 2–120 caracteres), **Nova senha** (mínimo 6 caracteres) e **Confirmar senha**, aplica nome (`updateProfile`) e senha (`updatePassword` / `confirmPasswordReset`), atualiza `/teachers/{uid}` (`displayName`, `onboardingCompleted: true`, `lastLoginAt`) via `syncTeacherProfile` e redireciona autenticado para `/`. | P0 | CA02, CA03 |
| RF05 | **Reenvio de convite e tratamento de e-mail já existente:** se o e-mail já estiver cadastrado em `/teachers` com cadastro pendente, permitir ao admin clicar em **"Reenviar link de cadastro"** sem duplicar registro nem perder dados; se o usuário já concluiu o cadastro, exibir aviso claro sem sobrescrever nome ou senha. | P1 | CA04, CA05 |
| RF06 | **Suporte bilíngue (PT-BR / EN-US) e i18n:** adicionar chaves nos dicionários `pt-br.ts` e `en-us.ts` com paridade auditada por `auditDictionaryKeyParity`. | P1 | CA02, CA03 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | **Segurança das credenciais:** nenhuma senha temporária utilizada na pré-criação é exibida ao admin, salva no Firestore, logada no console ou incluída na URL; apenas o token/link oficial do Firebase Auth é enviado ao e-mail do usuário. | P0 | CA01, CA02 |
| RNF02 | **100% compatível com build estático (`output: "export"`):** a rota `/concluir-cadastro` e o fluxo em `/admin` operam inteiramente via SDK client-side do Firebase, sem exigir API server-side paga, e passam em `build:static` e `scan-static-secrets.mjs`. | P0 | CA01–CA05 |
| RNF03 | **Acessibilidade e usabilidade mobile:** formulário de conclusão de cadastro com contraste WCAG AA, rótulos explícitos, `touch-target` ≥ 44px, mensagens de erro descritivas para link expirado/inválido e alternância claro/escuro + idioma. | P1 | CA02, CA03 |
| RNF04 | **Compatibilidade com Firestore Rules:** regras em `firestore.rules` validam os campos permitidos em `/teachers/{uid}` (incluindo eventual flag `onboardingCompleted` ou status de convite) sem quebrar logins Google/senha existentes nem o princípio de menor privilégio. | P0 | CA01, CA02, CA05 |
| RNF05 | **Zero regressão:** `typecheck`, `lint`, `test` passam integralmente; login atual em `/login` e criação direta no `/admin` continuam funcionando. | P0 | CA01–CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/admin-firestore.ts` — criação de conta secundária (`getSecondaryProvisioningAuth`), disparo de link de e-mail e listagem/reenvio em `/admin`
- `apps/lousa-viva/src/components/AdminClient.tsx` — formulário de convite por e-mail e ação de reenvio para professores pendentes
- `apps/lousa-viva/src/app/concluir-cadastro/page.tsx` + componente client `CompleteSignupClient.tsx` — conclusão de cadastro (nome + senha) a partir do link de e-mail
- `apps/lousa-viva/src/lib/teacher-firestore.ts` — `syncTeacherProfile` / atualização de `/teachers/{uid}`
- `apps/lousa-viva/src/lib/firebase-auth-shared.ts` — tradução amigável de erros de código/link expirado ou inválido do Firebase Auth
- `firestore.rules` — validação dos novos campos opcionais em `/teachers/{uid}` (com delegação ao `firestore-rules-author` na implementação)
- Configuração de **Domínios autorizados** e método de login / modelo de ação de e-mail no **Firebase Authentication Console** (`aulaplay-web`)

### Recursos necessários

- Projeto Firebase `aulaplay-web` com Firebase Authentication habilitado para provedor E-mail/Senha (e E-mail Link se a opção em `D01` for `sendSignInLinkToEmail`).
- Domínio de produção (`aulaplay-web.web.app`) e `localhost` cadastrados em *Authorized domains* no Firebase Auth.
- Nenhuma nova biblioteca externa ou servidor SMTP pago.

## Critérios de Aceitação / Entregas

- [x] **CA01 (Criação por e-mail e envio do link):** Dado que o administrador está autenticado em `/admin` (ou executa o script CLI autorizado) e informa um e-mail válido ainda não cadastrado, quando confirma o convite, então a conta é criada no Firebase Auth e em `/teachers/{uid}`, nenhuma senha provisória é exibida ou armazenada, e o Firebase envia um e-mail para o endereço informado com o link de conclusão do cadastro.
- [x] **CA02 (Conclusão do cadastro com nome e senha):** Dado que o professor recebeu o e-mail de convite e acessou o link para `/concluir-cadastro`, quando preenche seu nome completo e uma senha válida (com confirmação correspondente) e envia o formulário, então o `displayName` e a senha são salvos no Firebase Auth, o documento `/teachers/{uid}` é atualizado como ativo/concluído e o usuário é redirecionado já autenticado para a tela inicial do AulaPlay (`/`).
- [x] **CA03 (Link expirado, inválido ou já usado):** Dado que o professor abre `/concluir-cadastro` com um link expirado, adulterado ou já utilizado, quando a página valida o código/link com o Firebase Auth, então exibe mensagem clara explicando que o link expirou ou é inválido e orienta a solicitar o reenvio ao administrador (ou usar "Esqueci minha senha" em `/login`), sem quebrar a página nem autenticar o usuário.
- [x] **CA04 (Permissão e e-mail já existente - caso-limite/negativo):** Dado que um e-mail já possui conta no AulaPlay ou um usuário comum sem permissão em `/admins/{uid}` tenta chamar o fluxo administrativo, quando a ação é submetida, então o sistema bloqueia a criação duplicada/não autorizada, não altera os dados do usuário existente e oferece ao admin apenas a opção segura de reenviar link se o cadastro ainda estiver pendente.
- [x] **CA05 (Compatibilidade estática e não regressão):** Dado que todas as rotas foram compiladas, quando executados `typecheck`, `lint`, `test`, `build:static` e `scan-static-secrets.mjs`, então todos passam com `0` erros e o login tradicional em `/login` permanece intacto.

## O que a atividade não inclui

- Auto-cadastro público aberto na página `/login` sem convite prévio do administrador: motivo: o acesso de professores ao AulaPlay é controlado pelo administrador para evitar criação indiscriminada de contas e consumo indevido de chaves de IA compartilhadas.
- Servidor SMTP / template HTML próprio via Cloud Functions pagas (Blaze): motivo: manter compatibilidade com plano gratuito Spark e build estático usando os fluxos nativos de e-mail do Firebase Auth.
- Convite em lote via importação de planilha CSV: motivo: fora do escopo inicial; validar primeiro o fluxo unitário por e-mail.

### Considerado para o futuro (P2)

- Importação em lote de professores via lista de e-mails / CSV em `/admin`.
- Definição de expiração customizada e painel de auditoria de convites aceitos vs. pendentes com filtro dedicado.
- Vinculação automática com conta Google no mesmo e-mail durante a conclusão do cadastro.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Qual mecanismo de link do Firebase prefere usar para a conclusão de cadastro? **Opção A (Recomendada):** `sendSignInLinkToEmail` (link mágico sem senha prévia; o usuário entra direto pelo link em `/concluir-cadastro`, digita nome e cria a senha via `updatePassword` — requer ativar *Email link (passwordless sign-in)* no Firebase Console e informar o e-mail caso abra em outro dispositivo). **Opção B:** `sendPasswordResetEmail` com Custom Action URL apontando para `/concluir-cadastro` no Firebase Console (trata `oobCode` com `confirmPasswordReset` + `signInWithEmailAndPassword` + `updateProfile`, funcionando mesmo em outro dispositivo sem ativar passwordless, porém exige configurar o *Action URL* no Console do Firebase). | Dev / PO | Sim | Opção A — `sendSignInLinkToEmail` | 2026-12-22 |
| D02 | O formulário atual em `/admin` (com campos Nome + E-mail + Senha inicial) deve ser substituído pelo convite por e-mail ou mantido como opção alternativa ("Convite por e-mail" vs. "Criar com senha manual")? | PO | Não | Manter ambos os modos em `/admin` ("Convidar por e-mail" como padrão + "Criar com senha manual" como alternativa) | 2026-12-22 |
| D03 | Se o professor tentar acessar `/login` antes de concluir o cadastro pelo link, devemos exibir orientação específica ("Finalize seu cadastro pelo link enviado ao seu e-mail") ou permitir que ele use "Esqueci minha senha" normalmente? | PO / UX | Não | Exibir orientação específica se tentar entrar/recuperar antes de concluir ("Finalize seu cadastro pelo link enviado ao seu e-mail") e manter "Esqueci minha senha" para contas já concluídas | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Convite por e-mail em `/admin` e via script CLI | unit / integração | CA01 | Mockar Firebase Auth/Firestore e chamar a função de convite informando apenas `email`; executar também validação dos argumentos do script CLI. | Conta Auth e doc `/teachers/{uid}` criados com `onboardingCompleted: false`; função de envio de link do Firebase chamada uma vez com URL `/concluir-cadastro`; nenhuma senha exibida ou gravada no Firestore. |
| CT02 | Conclusão do cadastro com nome e senha | unit / integração | CA02 | Renderizar/executar fluxo de `/concluir-cadastro` com código/link válido mockado, preencher nome e senhas coincidentes e submeter. | `updateProfile` e definição de senha executados; `/teachers/{uid}` atualizado com `displayName` e `onboardingCompleted: true`; usuário autenticado redirecionado para `/`. |
| CT03 | Validação de senha divergente, curta ou nome vazio | unit | CA02 | Submeter `/concluir-cadastro` com nome vazio, senha < 6 caracteres ou confirmação diferente. | Formulário exibe erro inline acessível sem chamar o Firebase Auth. |
| CT04 | Link expirado, inválido ou aberto sem código | unit / manual | CA03 | Abrir `/concluir-cadastro` sem parâmetros ou simular erro `auth/expired-action-code` / `auth/invalid-action-code`. | Mensagem clara de link inválido/expirado é exibida; nenhuma mutação no usuário nem redirecionamento autenticado. |
| CT05 | Reenvio para cadastro pendente e bloqueio de não-admin | unit / integração | CA04 | Simular e-mail já existente com `auth/email-already-in-use` e testar regras de `firestore.rules` para escrita em `/teachers/{uid}` por não-admin. | Admin visualiza opção de reenviar link sem duplicar conta; não-admin não consegue criar/alterar outros professores. |
| CT06 | Paridade i18n, build estático e não regressão | build | CA05 | Executar `tsc --noEmit`, `eslint src`, `vitest run`, `node scripts/build-static.mjs` e `node scripts/scan-static-secrets.mjs`. | `0` erros em todos os checks e página `/concluir-cadastro` exportada em `out/`. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/lib/admin-firestore.ts`
  - `apps/lousa-viva/src/components/AdminClient.tsx`
  - `apps/lousa-viva/src/components/LoginClient.tsx`
  - `apps/lousa-viva/src/lib/teacher-firestore.ts`
  - `firestore.rules`
- Protótipo / mockup: N/A (seguir design system atual de `LoginClient.tsx` e `AdminClient.tsx`)
- Discussões relacionadas: `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: `apps/lousa-viva/src/components/LoginClient.tsx`
- Requisitos originais: pedido de 2026-12-22 — criar SDD para envio de apenas um e-mail pelo admin, criação automática do usuário e recebimento de link por e-mail para o usuário concluir o cadastro preenchendo nome e senha.
- Issue / PR relacionado: <!-- preencha após abrir o PR, ex.: PR #42 -->
