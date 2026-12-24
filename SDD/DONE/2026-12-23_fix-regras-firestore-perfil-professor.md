# [FIX] Regras do Firestore: só professor provisionado acessa dados e chaves de IA

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-23
> **Nota de conclusão:** validada no emulador do Firestore (19 cenários) e por testes unitários. **Regras publicadas em `aulaplay-web` em 2026-12-23** (o app com a nova mensagem de login ainda não foi publicado). Pendente: levar as regras para a `main`, revisar a lista de professores (D01) e trocar as chaves de IA. A mensagem de login para conta não provisionada não foi vista no navegador (sem emulador de Auth).

## Detalhes da Atividade

- **O que precisa ser feito:** Garantir que apenas professores cadastrados por um administrador (e os próprios administradores) acessem dados de professor, salas e chaves de IA, e que o e-mail de um perfil não possa ser trocado pelo de outra pessoa.
- **Problema e evidência:**
  - `isActiveTeacher()` em `firestore.rules` retorna verdadeiro quando `teachers/{uid}` não existe: uma conta recém-criada lê as chaves de IA com `scope == 'all_teachers'`.
  - A regra de criação de `teachers/{uid}` permite que o próprio usuário crie o perfil, com qualquer e-mail.
  - A regra de atualização não exige que o e-mail do perfil seja o da conta autenticada, o que permite sequestrar um convite.
- **Impacto de não fazer:** Vazamento e uso indevido de chaves de IA; professor removido volta ao sistema criando outra conta; sequestro de convite.
- **Para quem é destinado:** Administrador e professores do AulaPlay.
- **História de usuário:** Como administrador, quero que só quem eu cadastrei use a plataforma, para proteger as chaves de IA e as contas dos professores.
- **Como saberemos que deu certo:** 100% dos cenários do teste de regras no emulador passam (acessos indevidos negados e fluxos legítimos permitidos).

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Conta sem `teachers/{uid}` e que não é admin não acessa chaves de IA, baralhos, sessões, preferências nem cria salas. | P0 | CA01 |
| RF02 | Apenas administradores criam documentos em `teachers/{uid}`. | P0 | CA02 |
| RF03 | Na atualização feita pelo próprio professor, o e-mail do perfil deve ser o do token de autenticação. | P0 | CA03 |
| RF04 | Admin sem documento de professor mantém o acesso. | P0 | CA04 |
| RF05 | Professor já cadastrado e ativo mantém o acesso; desativado continua bloqueado. | P0 | CA05 |
| RF06 | No app, conta não provisionada é desconectada no login com mensagem clara (pt-BR e en-US). | P0 | CA06 |
| RF07 | O script `invite:teacher` passa a exigir credenciais de admin, com erro claro antes de criar a conta. | P1 | CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Fluxo do aluno (`/j`, sem autenticação) não muda. | P0 | CA05 |
| RNF02 | `typecheck`, `lint` e `test` com 0 erros. | P0 | CA08 |

### Dependências técnicas

- `firestore.rules`
- `apps/lousa-viva/src/lib/teacher-firestore.ts`
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` e `en-us.ts`
- `apps/lousa-viva/scripts/invite-teacher.mjs`

### Recursos necessários

- Emulador do Firestore (Java 21) para validar as regras.
- Acesso de administrador ao projeto Firebase para publicar as regras, revisar a lista de professores e trocar as chaves de IA.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que uma conta autenticada não tem perfil e não é admin, quando tenta ler `aiKeys`, gravar um baralho ou criar uma sala, então o acesso é negado.
- [x] **CA02:** Dado que uma conta não é admin, quando tenta criar `teachers/{uid}` (inclusive o próprio), então a gravação é negada.
- [x] **CA03:** Dado que um professor tem perfil, quando tenta trocar o e-mail do perfil por outro que não é o da conta, então a gravação é negada.
- [x] **CA04:** Dado um admin sem perfil de professor, quando usa baralhos, salas e chaves de IA, então o acesso é permitido.
- [x] **CA05:** Dado um professor cadastrado, quando usa o app, então o acesso é permitido se ativo e negado se desativado; o aluno continua entrando na sala sem autenticação.
- [x] **CA06:** Dada uma conta não provisionada, quando faz login, então é desconectada e vê a mensagem de conta sem acesso.
- [x] **CA07:** Dado o script de convite sem `AULAPLAY_ADMIN_EMAIL`/`PASSWORD`, quando é executado, então falha antes de criar qualquer conta.
- [x] **CA08:** Dada a entrega, quando rodo `typecheck`, `lint` e `test`, então passam com 0 erros.

## O que a atividade não inclui

- Publicar as regras em produção: motivo: exige autorização explícita do responsável.
- Trocar as chaves de IA e revisar contas existentes: motivo: ação operacional no console e no painel.
- Desligar o cadastro público no Firebase Auth: motivo: o painel cria contas pelo cliente; depende de mover o provisionamento para Cloud Functions.
- Demais achados do convite de 24h (ordem de consumo do token, enumeração de contas, exclusão recursiva, conferência de e-mail no Auth dentro da function): motivo: o fluxo de 24h não está ativo; SDD própria.

### Considerado para o futuro (P2)

- Testes de regras rodando no CI.
- Exigir `createdBy` ou custom claim para professores, após revisar os perfis legados.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Existe perfil em `teachers/` que o admin não reconhece (criado por autocadastro)? Ele continua válido após este fix. | PO | Não (bloqueia só o encerramento do incidente) | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Intruso sem perfil | integração (emulador) | CA01, CA02 | Autenticar uid sem perfil; ler chave, gravar baralho, criar o próprio perfil. | Tudo negado. |
| CT02 | Troca de e-mail | integração (emulador) | CA03 | Professor atualiza o perfil com o e-mail de outra pessoa. | Negado; com o próprio e-mail, permitido. |
| CT03 | Admin sem perfil | integração (emulador) | CA04 | Admin lê chave, grava baralho e cria perfil de professor. | Permitido. |
| CT04 | Professor ativo e desativado | integração (emulador) | CA05 | Ler chave e gravar baralho nos dois estados. | Permitido / negado. |
| CT05 | Login não provisionado | unit | CA06 | Sincronizar perfil inexistente de usuário não admin. | Erro de conta sem acesso; nenhuma gravação. |
| CT06 | Script sem admin | manual | CA07 | Rodar `invite:teacher` sem as variáveis de admin. | Falha antes de criar conta. |
| CT07 | Não regressão | build | CA08 | Rodar `typecheck`, `lint`, `test`. | 0 erros. |

## URL Complementar

- Documentação técnica: `firestore.rules`, `apps/lousa-viva/scripts/test-firestore-rules.mjs`
- Protótipo / mockup: N/A (sem mudança visual além do texto de erro).
- Discussões relacionadas: `SDD/DONE/2026-12-22_admin-convidar-professor-por-email-link-24h.md`
- Referências de design: N/A.
- Requisitos originais: avaliação do projeto de 2026-12-23.
- Issue / PR relacionado: preencher após abrir o PR.
