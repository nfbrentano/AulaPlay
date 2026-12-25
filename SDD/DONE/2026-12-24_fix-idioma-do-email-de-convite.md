# [FIX] Convite de professor no idioma usado pelo administrador

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-25
> **Nota de conclusão:** CT01 a CT03 passaram (CA01 a CA05). CT05 (CA06) e CT06 (CA07) passaram em 2026-12-25; o CT06 foi feito em ambiente local, sem preferência salva. CT04 passou em 2026-12-25, em produção: e-mail e página de cadastro em `pt-BR` e em `en-US`. O PR #15 foi integrado em 2026-12-24.

## Detalhes da Atividade

- **O que precisa ser feito:** o e-mail de convite (e o reenvio) deve sair em `pt-BR` ou `en-US`, conforme o idioma que o administrador está usando na interface ao convidar. A página de conclusão de cadastro aberta pelo link deve usar o mesmo idioma.
- **Problema e evidência:** o mailer das Cloud Functions já recebe `locale`, mas o envio usado quando as functions estão desligadas (`NEXT_PUBLIC_ENABLE_INVITE_24H_FUNCTIONS` diferente de `true`, ou functions indisponíveis) usa `sendSignInLinkToEmail` sem definir `auth.languageCode`. O idioma do admin é descartado.
- **Impacto de não fazer:** o professor recebe o e-mail em um idioma diferente do usado pela escola.
- **Para quem é destinado:** administrador que convida e professor convidado.
- **História de usuário:** Como administrador, quero que o convite saia no idioma que estou usando, para que o professor entenda o e-mail.
- **Como saberemos que deu certo:** 100% dos três caminhos de envio pelo Firebase Auth (convite, reenvio e reenvio após functions indisponíveis) com o idioma do admin definido antes do envio.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | O convite pelo link do Firebase Auth usa o idioma atual do admin. | P0 | CA01, CA02 |
| RF02 | O reenvio do convite usa o idioma atual do admin. | P0 | CA03 |
| RF03 | Sem idioma informado ou com valor não suportado, usar `pt-BR`. | P0 | CA04 |
| RF04 | O link de convite e de reenvio leva `?lang=` com o mesmo idioma do e-mail, nos dois caminhos de envio (Firebase Auth e Cloud Functions). | P0 | CA06, CA07 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Sem dependências novas e sem mudança no modelo de dados do Firestore. | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/admin-firestore.ts`
- `functions/src/invite-core.ts`
- Leitura de `?lang=` já existente em `apps/lousa-viva/src/lib/i18n/core.ts`.
- Localização dos modelos de e-mail do Firebase Authentication (cabeçalho `X-Firebase-Locale`, enviado pelo SDK a partir de `auth.languageCode`).

### Recursos necessários

- Para a validação manual: acesso de administrador e uma caixa de e-mail de teste.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o admin usa a interface em `en-US`, quando convida um professor, então o envio é feito com `languageCode = "en-US"`.
- [x] **CA02:** Dado que o admin usa a interface em `pt-BR`, quando convida um professor, então o envio é feito com `languageCode = "pt-BR"`.
- [x] **CA03:** Dado que o admin usa a interface em `en-US`, quando reenvia um convite pendente (com as functions desligadas ou indisponíveis), então o envio é feito com `languageCode = "en-US"`.
- [x] **CA04:** Dado que nenhum idioma suportado foi informado, quando o convite é enviado, então o envio é feito com `languageCode = "pt-BR"`.
- [x] **CA05:** Dado que um convite foi enviado, quando o documento do professor é gravado, então nenhum campo novo é adicionado.
- [x] **CA06:** Dado que o admin usa a interface em `en-US`, quando convida ou reenvia, então o link aponta para `/concluir-cadastro` com `lang=en-US`.
- [x] **CA07:** Dado que o link tem `lang=en-US`, quando o professor o abre sem preferência salva, então a página aparece em inglês.

## O que a atividade não inclui

- Alterar o texto dos e-mails: o texto do link de acesso é o modelo padrão do Firebase; o do mailer próprio já existe nos dois idiomas. Motivo: fora do pedido.
- Salvar `?lang=` como preferência do professor: após recarregar o app, vale a preferência salva ou `pt-BR`. Motivo: o pedido é sobre o convite e a página de cadastro.
- Convite pelo script `invite:teacher`: motivo: não há administrador com interface e idioma escolhidos.
- Guardar o idioma do convite no Firestore: motivo: o reenvio usa o idioma atual de quem reenvia.

### Considerado para o futuro (P2)

- Guardar o idioma do convite como preferência inicial do professor.

## Dúvidas em aberto

N/A: não há dúvidas bloqueantes.

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Convite em `en-US` | unit | CA01, CA05 | Convidar com `locale: "en-US"` | `languageCode` é `en-US` no momento do envio |
| CT02 | Convite em `pt-BR` e sem idioma | unit | CA02, CA04 | Convidar com `pt-BR`, sem `locale` e com `fr-FR` | `languageCode` é `pt-BR` |
| CT03 | Reenvio em `en-US` | unit | CA03 | Reenviar com functions desligadas e com functions indisponíveis | `languageCode` é `en-US` nos dois |
| CT04 | E-mail real | manual | CA01, CA02 | Convidar um e-mail de teste em cada idioma | E-mail recebido e página aberta no idioma do admin |
| CT05 | Link com idioma | unit | CA06 | Convidar e reenviar com `en-US`, pelos dois caminhos | Link com `lang=en-US` |
| CT06 | Página de cadastro | manual | CA07 | Abrir `/concluir-cadastro?lang=en-US` sem preferência salva | Textos em inglês |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/lib/admin-firestore.ts`, `functions/src/invite-mailer.ts`
- Protótipo / mockup: N/A
- Discussões relacionadas: N/A
- Referências de design: N/A
- Requisitos originais: pedido de 2026-12-24
- Issue / PR relacionado: PR #15
