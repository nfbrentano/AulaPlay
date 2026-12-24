# [FIX] Vulnerabilidades em dependências (nodemailer, image-size, uuid)

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24
> **Nota de conclusão:** `pnpm audit` sem vulnerabilidades; typecheck, lint, testes e builds passaram em Node 24 e, no CI do PR 19, em Node 22. Nada foi publicado em produção.

## Detalhes da Atividade

- **O que precisa ser feito:** Atualizar as três dependências com alertas de segurança abertos.
- **Problema e evidência:** Em 2026-12-24 o Dependabot mostra 43 alertas (23 falhas): `nodemailer` 7.0.13 (20 falhas, 40 alertas, Cloud Functions), `image-size` 1.2.1 (2 altas, por dentro do `pptxgenjs`) e `uuid` 9.0.1 (1 média, por dentro do `firebase-admin`).
- **Impacto de não fazer:** Publicar as Cloud Functions levaria junto um envio de e-mail com falhas conhecidas, e os alertas escondem os próximos.
- **Para quem é destinado:** Mantenedor do AulaPlay.
- **História de usuário:** Como mantenedor, quero as dependências sem falhas conhecidas, para publicar o sistema sem esse risco.
- **Como saberemos que deu certo:** `pnpm audit` sem nenhuma vulnerabilidade e testes e build passando.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | `nodemailer` em versão sem falhas conhecidas (10.1.4 ou mais nova) | P0 | CA01, CA02 |
| RF02 | `image-size` 2.0.3 ou mais nova | P0 | CA01, CA03 |
| RF03 | `uuid` 11.1.1 ou mais nova | P0 | CA01, CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | O e-mail de convite e a exportação em PPTX continuam funcionando como antes | P0 | CA02, CA03 |
| RNF02 | Node 22 (CI e Cloud Functions) continua suportado | P0 | CA05 |

### Dependências técnicas

- `functions/package.json`, `functions/src/invite-mailer.ts`. O `uuid` também é fixado em `overrides` aqui, porque o deploy das functions instala só esta pasta e não lê os overrides da raiz
- `package.json` da raiz (`pnpm.overrides`) e `pnpm-lock.yaml`
- `apps/lousa-viva/src/lib/deck-export.ts`

### Recursos necessários

- N/A: os testes de e-mail usam um servidor SMTP local, sem credenciais.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o repositório atualizado, quando rodo `pnpm audit`, então nenhuma vulnerabilidade é listada.
- [x] **CA02:** Dado um servidor SMTP, quando o convite é enviado, então chega um e-mail ao destinatário informado, com assunto, texto, HTML e link.
- [x] **CA03:** Dado um baralho, quando a exportação PPTX é executada, então um arquivo `.pptx` é gerado. _(testes automáticos; o `image-size` não vai para o pacote do navegador)_
- [x] **CA04:** Dado as bibliotecas do Google usadas pelo `firebase-admin`, quando carregam o `uuid` por `require`, então geram identificadores sem erro.
- [x] **CA05:** Dado o CI com Node 22, quando roda typecheck, lint, testes e build, então tudo passa.

## O que a atividade não inclui

- Publicar as Cloud Functions: motivo: depende de decisão e de configuração do projeto
- Atualizar `firebase-admin` para a versão 14: motivo: mudança maior, sem necessidade para estes alertas
- Usar o `nodemailer` 11: motivo: lançado há dois dias, recusa endereços que antes aceitava e não corrige nenhum alerta a mais

### Considerado para o futuro (P2)

- Atualização automática de dependências (Dependabot com PRs)

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: não há decisão pendente para implementar | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Auditoria | manual | CA01 | `pnpm audit`, e `npm audit` numa instalação só de `functions` | Nenhuma vulnerabilidade |
| CT02 | Envio por SMTP | integração | CA02 | Enviar o convite a um servidor SMTP local | Mensagem recebida completa |
| CT03 | Exportação PPTX | unit | CA03 | Testes de `deck-export` | Bytes do `.pptx` gerados |
| CT04 | `uuid` por `require` | integração | CA04 | Carregar o `uuid` a partir dos consumidores | `v4()` funciona |
| CT05 | Conferências do CI | integração | CA05 | typecheck, lint, testes e build | Tudo passa |

## URL Complementar

- **Documentação técnica:** https://nodemailer.com/guides/upgrading-to-v11
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Aviso do GitHub no push do PR 14
- **Referências de design:** N/A
- **Requisitos originais:** Pedido para corrigir as falhas listadas
- **Issue / PR relacionado:** https://github.com/nfbrentano/AulaPlay/pull/19
