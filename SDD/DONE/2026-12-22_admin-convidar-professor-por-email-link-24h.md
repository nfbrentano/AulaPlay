# [FEAT] Admin convida professor por e-mail com link de cadastro válido por 24h

> **Status:** Concluída
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-23

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que o administrador, na aba de professores do `/admin`, adicionar um professor informando apenas o e-mail; o professor recebe um link de cadastro por e-mail e, ao abrir, preenche nome, senha e confirmação, concluindo a própria conta. O link é válido por 24 horas por padrão, com reenvio que renova a janela e mensagem clara quando expira.
- **Problema e evidência:** A tela `/admin` já tem a aba de professores e parte da base existe na árvore de trabalho: `lib/admin-firestore.ts` exporta `inviteTeacherByEmailAsAdmin`, `resendTeacherInviteLink`, `listTeachersForAdmin`, `setTeacherActiveStatus`, `createTeacherAccountAsAdmin` e `sendTeacherPasswordReset`; `AdminClient.tsx` já alterna modos de convite/manual; a rota `/concluir-cadastro` (`CompleteSignupClient.tsx`) coleta nome/senha e trata link inválido/expirado. Porém, o convite usa `sendSignInLinkToEmail` do Firebase Auth, e o link desse mecanismo expira em 1 hora, prazo fixo e não configurável — não atende o requisito de 24h, nem o reenvio renova uma janela própria: apenas reemite link de 1h e atualiza `invitedAt`.
- **Impacto de não fazer:** Professores convidados no fim do dia perdem o link antes de abrir o e-mail; o admin precisa reenviar convites com frequência; o prazo prometido de 24h não existe de fato e não há como auditá-lo.
- **Para quem é destinado:** Administrador do AulaPlay (dono da conta/instância) que provisiona professores; professor convidado que completa o cadastro sem falar com o admin.
- **História de usuário:** Como administrador, quero convidar um professor pelo e-mail dele e deixar o link de cadastro válido por 24 horas, para que ele conclua nome e senha no próprio ritmo, sem eu reenviar convite toda hora.
- **Como saberemos que deu certo:** Convite criado em <= 3 cliques a partir da aba de professores; 100% dos convites gravam janela de 24h (`expiresAt = invitedAt + 24h`) e a tela do admin mostra status por professor (pendente, concluído, expira em Xh, expirado); link aberto dentro de 24h conclui o cadastro e link aberto após 24h é recusado com mensagem que orienta pedir reenvio; token do convite é de uso único (segunda abertura falha); `typecheck`, `lint`, `test`, `build:static` com 0 erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Na aba de professores do `/admin`, manter o formulário de convite por e-mail: valida e-mail, verifica duplicidade (pendente/concluída) e cria o registro de convite do professor em até 3 cliques, sem exigir senha ou nome do lado do admin. | P0 | CA01, CA05 |
| RF02 | Convite com janela própria de 24h: ao convidar (ou reenviar) via Cloud Functions (Blaze + Admin SDK), gravar em `teachers/{uid}` os campos `invitedAt` e `expiresAt = invitedAt + 24h` e gerar um token de convite opaco (aleatório criptográfico) gravado apenas como hash (`inviteTokenHash`); o link enviado aponta para `/concluir-cadastro` carregando e-mail e token, e a validade real é a janela de 24h — mantendo `sendSignInLinkToEmail` (1h) apenas como fallback caso Functions esteja indisponível/desligado. | P0 | CA02, CA03 |
| RF03 | Entrega do link ao professor por e-mail automático via SMTP / API transacional (ex.: Resend ou SMTP via Secret no Cloud Functions), sempre com botão de copiar o link manualmente na tela do admin como alternativa/fallback (mesmo padrão de "copiar" já usado no app); o e-mail informa prazo de 24h. | P0 | CA02 |
| RF04 | Conclusão do cadastro em `/concluir-cadastro`: professor preenche nome, senha e confirmação (senha >= 6 caracteres); ao enviar, a Cloud Function valida o token de 24h, define senha e `displayName` via Admin SDK, marca `onboardingCompleted: true`, consome o token (uso único), autentica o professor na sessão e redireciona diretamente para `/` (tela inicial). | P0 | CA04 |
| RF05 | Expiração tratada de ponta a ponta: abrir o link após 24h (ou com token já consumido/inválido) mostra mensagem orientando pedir reenvio, sem expor dados nem permitir concluir; o texto já existente de link expirado é reusado nos dois idiomas do dicionário. | P0 | CA06 |
| RF06 | Reenvio pelo admin: botão por professor pendente regenera token, redefine `invitedAt`/`expiresAt` (+24h) e reentrega o link; professores concluídos não recebem reenvio (erro claro). | P0 | CA07 |
| RF07 | Lista de professores do admin mostra, por linha: e-mail, nome (quando concluído), situação do convite (pendente/expira em Xh/expirado/concluído), ativo/inativo e ações (reenviar, ativar/desativar), atualizando após cada ação sem recarregar a página. | P1 | CA08 |
| RF08 | Professor desativado (`active: false`) não consegue concluir cadastro nem entrar; reativação pelo admin devolve o acesso. | P1 | CA09 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Segurança do convite: token aleatório criptográfico (>= 128 bits), armazenado apenas como hash, uso único, jamais logado; URL do link não carrega segredo além do token opaco; comparador em tempo constante. | P0 | CA03, CA06 |
| RNF02 | Regras do Firestore (`firestore.rules`) restringem `teachers/{uid}` e os campos de convite: professor autenticado só altera os próprios campos de perfil/onboarding; gravação de `inviteTokenHash`/`expiresAt` restrita ao fluxo de administração; ninguém lista `teachers` sem ser admin. | P0 | CA10 |
| RNF03 | Limite de reenvio por professor (ex.: no máximo 1 reenvio por 5 minutos) para evitar uso do e-mail como alvo de spam; mensagem de erro clara ao atingir. | P1 | CA11 |
| RNF04 | Dados mínimos (LGPD): convite guarda apenas e-mail, nome (quando informado pelo professor), situação e datas; sem dado sensível além disso; exclusão do professor remove o registro do convite. | P1 | CA12 |
| RNF05 | Mensagens das duas linguagens (pt-BR/en-US) vêm do dicionário `lib/i18n`, incluindo e-mails e erros; 0 string crua nova. | P1 | CA13 |
| RNF06 | Zero regressão: `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs` com 0 erros; login, reset de senha, chaves de AI e abas atuais do admin intactos. | P0 | CA14 |

### Dependências técnicas

- `apps/lousa-viva/src/components/AdminClient.tsx` — aba de professores, modos convite/manual, lista e ações.
- `apps/lousa-viva/src/lib/admin-firestore.ts` — `inviteTeacherByEmailAsAdmin`, `resendTeacherInviteLink`, `listTeachersForAdmin`, `setTeacherActiveStatus`, `createTeacherAccountAsAdmin`, `sendTeacherPasswordReset` (base atual a ajustar para token próprio de 24h).
- `apps/lousa-viva/src/app/concluir-cadastro/` + `components/CompleteSignupClient.tsx` + `lib/complete-signup.ts` — tela de conclusão e validação do link.
- `apps/lousa-viva/src/lib/firebase-auth-shared.ts` — tradução de erros do Firebase Auth (link expirado/inválido).
- `firestore.rules` — regras da coleção `teachers` e campos de convite.
- `functions/` (nova camada Firebase Cloud Functions — plano Blaze + Secrets) — geração/hash/validação do token de 24h via Admin SDK, envio transacional via SMTP/Resend, definição de senha/displayName na conclusão e exclusão conjunta (`teachers/{uid}` + usuário Firebase Auth).
- `SDD/DONE/2026-12-07_login-firebase-e-firestore-free.md` — base de login/perfis de professor.

### Recursos necessários

- Pessoa dev full-stack do app (front `/admin` + `/concluir-cadastro` + regras Firestore).
- Envio de e-mail operacional no Firebase (Blaze) ou decisão do PO pelo fluxo de copiar link.
- E-mail/assunto do convite redigidos nos dois idiomas.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que sou admin autenticado na aba de professores, quando informo um e-mail novo e confirmo, então o convite é criado em <= 3 cliques sem pedir nome/senha, e a lista passa a exibir o professor como pendente.
- [x] **CA02:** Dado um convite criado agora, quando inspeciono o registro em `teachers/{uid}` e o e-mail recebido, então existem `invitedAt` e `expiresAt` com diferença de exatamente 24h, e o link recebido aponta para `/concluir-cadastro` informando o prazo de 24h.
- [x] **CA03:** Dado o link do convite, quando abro 23h59 após o convite, então o cadastro abre normalmente; nenhum token legível/hash aparece exposto no link além do token opaco de uso único.
- [x] **CA04:** Dado o link válido aberto pelo professor, quando ele preenche nome, senha e confirmação e envia, então a senha passa a valer no login, `onboardingCompleted` fica `true`, `displayName` fica gravado, o token do convite é consumido e o professor é autenticado e redirecionado para `/` (tela inicial).
- [x] **CA05:** Dado um e-mail já convidado (pendente), quando o admin tenta convidar de novo, então recebe mensagem clara de convite pendente, sem duplicar professor nem reenviar e-mail; para e-mail já concluído, mensagem de professor já cadastrado.
- [x] **CA06:** Dado o link aberto 25h após o convite (ou já usado), quando o professor tenta concluir, então a tela recusa com a mensagem de expiração/validade e orienta pedir reenvio; nenhum dado é gravado.
- [x] **CA07:** Dado um professor pendente (mesmo com convite expirado), quando o admin clica em reenviar, então um novo token é gerado, a janela volta a 24h e o professor recebe o novo link; concluídos recebem erro claro em vez de reenvio.
- [x] **CA08:** Dado a lista de professores, quando um convite está a 1h do fim, então a linha mostra "expira em Xh" (contagem coerente com `expiresAt`) e, após o prazo, "expirado", sem recarregar a página após ações.
- [x] **CA09:** Dado um professor desativado pelo admin, quando ele tenta concluir cadastro ou entrar, então é barrado com mensagem clara; ao reativar, volta a conseguir.
- [x] **CA10:** Dado um usuário autenticado comum (professor), quando tenta ler/escrever documentos de `teachers` de outro professor ou alterar `inviteTokenHash`/`expiresAt`, então as regras do Firestore negam a operação; apenas o fluxo de administração escreve esses campos.
- [x] **CA11:** Dado reenvios repetidos para o mesmo professor em menos de 5 minutos, quando o admin clica novamente em reenviar, então o limite é aplicado com mensagem clara e nenhum e-mail extra sai.
- [x] **CA12:** Dado o pedido de exclusão de um professor pelo admin, quando confirmo, então o documento em `teachers/{uid}` (com os dados do convite) e a conta correspondente no Firebase Auth são removidos juntos via Admin SDK (sem órfãos).
- [x] **CA13:** Dado idioma en-US ativo, quando percorro a aba de professores, o e-mail recebido e a tela de conclusão, então todos os textos aparecem em inglês via dicionário.
- [x] **CA14:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs` e o fluxo admin->convite->conclusão->login, então tudo passa com 0 erros e nenhum segredo/token em log.

## O que a atividade não inclui

- Papéis além de admin/professor (ex.: coordenador, escola como entidade): motivo: prematuro; arquitetura de perfil não deve impedir depois.
- Cadastro aberto por conta própria (self-signup público): motivo: entrada de professores controlada pelo admin é requisito implícito do produto.
- Convite em lote (colar vários e-mails): motivo: adiar até validar o fluxo unitário.
- Termos de uso/consentimento LGPD na tela de conclusão: motivo: LGPD segue postergado pelo PO; não inviabilizar depois.

### Considerado para o futuro (P2)

- Convite em lote por lista de e-mails.
- Prazo configurável por convite (24h padrão, admin pode estender).
- Relatório de convites pendentes/expirados com exportação.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O link chega por e-mail automático (Functions no Blaze) ou o admin copia e envia por conta própria? | PO | Sim | **Cloud Functions (Blaze) com envio automático via SMTP / API transacional (ex.: Resend/SMTP em Secret) + botão de copiar link manual como fallback na tela do Admin**, validando o token de 24h via Admin SDK. | 2026-12-22 |
| D02 | `sendSignInLinkToEmail` é mantido como fallback de 1h ou totalmente substituído pelo token de 24h? | Dev | Não | **Manter `sendSignInLinkToEmail` apenas como fallback** quando Cloud Functions estiver indisponível ou desligado; fluxo padrão usa o token próprio de 24h. | 2026-12-22 |
| D03 | Na exclusão de professor (`CA12`) e pós-conclusão do cadastro (`RF04`), qual é o comportamento esperado? | PO | Não | **Exclusão** remove tanto `teachers/{uid}` quanto o usuário no Firebase Auth (via Admin SDK). **Após concluir o cadastro**, autenticar o professor automaticamente e abrir `/` (tela inicial). | 2026-12-22 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Convite criado com janela de 24h | unit/integração | CA01, CA02 | Chamar `inviteTeacherByEmailAsAdmin` com e-mail novo; inspecionar `teachers/{uid}` e o link gerado. | `expiresAt - invitedAt === 24h`; link para `/concluir-cadastro` com token opaco; hash gravado, token legível não. |
| CT02 | Cadastro concluído dentro da janela | integração/e2e | CA03, CA04 | Abrir o link com relógio em +23h59; preencher nome/senha; enviar; tentar login. | Cadastro concluído; login funciona; token consumido. |
| CT03 | Link expirado é recusado | integração/e2e | CA06 | Avançar relógio para +25h (ou usar `expiresAt` passado) e abrir/submeter o link. | Recusa com mensagem de expiração; nada gravado. |
| CT04 | Token de uso único | unit/integração | CA06 | Repetir a submissão com o mesmo token após sucesso. | Segunda submissão falha como inválida. |
| CT05 | Conflitos de convite duplicado | unit | CA05 | Convidar e-mail pendente e e-mail concluído novamente. | Status `already_pending`/`already_completed` sem novo e-mail. |
| CT06 | Reenvio renova a janela | integração | CA07 | Reenviar convite pendente; conferir registro e mensagem recebida. | Novo token/hash; `expiresAt` volta a +24h; concluído não recebe. |
| CT07 | Lista e contagem de expiração | manual/e2e | CA08 | Abrir aba de professores com convites em idades variadas. | Estados pendente/expira em Xh/expirado/concluído corretos; ações sem reload. |
| CT08 | Professor desativado barrado | integração/manual | CA09 | Desativar professor pendente e tentar concluir/entrar; reativar e tentar de novo. | Barrado; após reativar, conclui/entra. |
| CT09 | Regras do Firestore negam escrita estranha | integração | CA10 | Como professor autenticado, tentar ler/escrever `teachers` de outro uid e alterar campos de convite. | Todas as operações negadas pelas regras. |
| CT10 | Limite de reenvio aplicado | unit/manual | CA11 | Reenviar duas vezes em menos de 5 minutos. | Segundo reenvio bloqueado com mensagem. |
| CT11 | Exclusão limpa convite | integração | CA12 | Excluir professor convidado. | Documento de `teachers` removido junto com os dados do convite. |
| CT12 | Duas linguagens cobertas | manual | CA13 | Percorrer admin, e-mail e conclusão em pt-BR e en-US. | Todos os textos traduzidos pelo dicionário. |
| CT13 | Não regressão e segredos | build | CA14 | Rodar `typecheck`, `lint`, `test`, `build:static`, `scan-static-secrets.mjs`. | 0 erros; nenhum token/segredo em log. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/components/AdminClient.tsx`
  - `apps/lousa-viva/src/lib/admin-firestore.ts`
  - `apps/lousa-viva/src/app/concluir-cadastro/page.tsx`
  - `apps/lousa-viva/src/components/CompleteSignupClient.tsx`
  - `apps/lousa-viva/src/lib/complete-signup.ts`
  - `apps/lousa-viva/src/lib/firebase-auth-shared.ts`
  - `firestore.rules`
- Protótipo / mockup: N/A — reutiliza a aba de professores e a tela de conclusão existentes.
- Discussões relacionadas: `SDD/DONE/2026-12-07_login-firebase-e-firestore-free.md`, `SDD/DONE/2026-12-22_hardening-seguranca-headers-csp.md`, `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: `SDD/DONE/2026-12-14_publicacao-gratuita-google-firebase-e-ci-github.md`, `SDD/DONE/2026-12-07_fix-estabilidade-conector-multimodal-e-storage.md`
- Requisitos originais: pedido de 2026-12-22 — admin adiciona professor por e-mail; professor recebe link de cadastro de senha/nome etc. com validade padrão de 24h.
- Issue / PR relacionado: preencher após abrir o PR.
