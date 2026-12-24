# [FIX] Tela Histórico quebra ao formatar data e hora

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-23
> **Nota de conclusão:** validada por teste unitário e em `/history` local com sessões reais. Ainda não publicada em produção.

## Detalhes da Atividade

- **O que precisa ser feito:** A tela `/history` deve listar as sessões com data e hora, sem erro.
- **Problema e evidência:** Com pelo menos uma sessão salva, a tela quebra com `TypeError: Invalid option : option`. `HistoryClient.tsx` pede `dateStyle`/`timeStyle`, e `formatAppDate` (`lib/i18n/core.ts`) sempre adiciona `month`, `day` e `year`, combinação que o `Intl.DateTimeFormat` rejeita.
- **Impacto de não fazer:** O professor não consegue ver nem reabrir o histórico.
- **Para quem é destinado:** Professor logado.
- **História de usuário:** Como professor, quero abrir o histórico, para revisar as sessões aplicadas.
- **Como saberemos que deu certo:** 0 erros no console em `/history` com sessões salvas.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | `formatAppDate` aceita `dateStyle`/`timeStyle` sem somar os campos padrão. | P0 | CA01 |
| RF02 | Sem opções (ou só com campos soltos), o formato atual é mantido. | P0 | CA02 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | `typecheck`, `lint` e `test` com 0 erros. | P0 | CA03 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/i18n/core.ts`

### Recursos necessários

- N/A: correção local, sem acesso ou asset novo.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que há sessões salvas, quando abro `/history`, então cada item mostra data e hora curtas e o console não tem erro.
- [x] **CA02:** Dado um chamador sem `dateStyle`/`timeStyle`, quando a data é formatada, então o resultado é igual ao de antes; data inválida devolve a entrada original.
- [x] **CA03:** Dada a entrega, quando rodo `typecheck`, `lint` e `test`, então passam com 0 erros.

## O que a atividade não inclui

- Redesign do Histórico: motivo: outra iniciativa.
- `error.tsx` para falhas de tela: motivo: melhoria separada.

### Considerado para o futuro (P2)

- Testes que renderizem as telas principais.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Nenhuma. | N/A | Não | N/A | 2026-12-23 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Estilo de data e hora | unit | CA01 | Formatar com `dateStyle: "short", timeStyle: "short"` nos dois idiomas. | Não lança erro. |
| CT02 | Formato padrão | unit | CA02 | Formatar sem opções e com data inválida. | Mesmo formato de antes. |
| CT03 | Tela real | manual | CA01 | Abrir `/history` com sessões. | Lista renderiza, 0 erros. |
| CT04 | Não regressão | build | CA03 | Rodar `typecheck`, `lint`, `test`. | 0 erros. |

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/components/HistoryClient.tsx`, `apps/lousa-viva/src/lib/i18n/core.ts`
- Protótipo / mockup: N/A (sem mudança visual).
- Discussões relacionadas: `SDD/DONE/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: N/A.
- Requisitos originais: avaliação do projeto de 2026-12-23.
- Issue / PR relacionado: preencher após abrir o PR.
