# [FIX] Lista de baralhos salvos não carrega

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2027-01-01 · **Atualizada em:** 2027-01-01

## Detalhes da Atividade

- **O que precisa ser feito:** Fazer o Início voltar a listar os baralhos salvos e permitir achar, pela busca, também os que ainda não foram carregados.
- **Problema e evidência:** No código local, ainda não publicado, o Início mostra "Não foi possível carregar suas salas e baralhos" para todo professor, mesmo com internet. `listTeacherDecksPage` pede `limit(pageSize + 1)`, ou seja, 51 documentos, e a regra do Firestore recusa listas acima de 50 (`permission-denied`, conferido no emulador em 2027-01-01 com contas de 3 e de 55 baralhos). Os testes automáticos passam porque não consultam as regras. Além disso, a busca filtra só o que já foi carregado: procurar um baralho da segunda página responde "Nenhum baralho encontrado" e esconde "Carregar mais baralhos".
- **Impacto de não fazer:** Ao publicar, todos os professores perdem o acesso aos baralhos, às pastas e às salas ativas pelo Início.
- **Para quem é destinado:** Professores com jogos salvos.
- **História de usuário:** Como professor, quero ver e achar todos os meus baralhos, para reabrir uma aula sem refazê-la.
- **Como saberemos que deu certo:** 100% dos baralhos alcançáveis em contas com 0, 3, 50, 51 e 55 baralhos.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | A lista carrega respeitando o limite de 50 por consulta das regras | P0 | CA01, CA02 |
| RF02 | A busca sem resultado, com baralhos por carregar, não afirma que o baralho não existe e permite carregar o restante | P1 | CA03, CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | As regras do Firestore não são afrouxadas | P0 | CA05 |

### Dependências técnicas

- `apps/lousa-viva/src/lib/teacher-firestore.ts`, `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`, `firestore.rules`

### Recursos necessários

- Emulador com os dados de `apps/lousa-viva/scripts/seed-emulator.mjs`.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um professor com 3 baralhos, quando abre o Início, então vê os 3, sem aviso de erro e sem "Carregar mais".
- [x] **CA02:** Dado um professor com 55 baralhos, quando usa "Carregar mais", então vê os 55, sem repetição; com exatamente 50, não fica preso num botão que não traz nada.
- [x] **CA03:** Dado baralhos ainda não carregados, quando a busca não acha nada, então a tela diz que a busca cobre só os carregados e oferece carregar mais.
- [x] **CA04:** Dado todos os baralhos carregados, quando a busca não acha nada, então a mensagem atual continua.
- [x] **CA05:** Dado uma consulta de 51 baralhos feita direto ao banco, quando as regras a avaliam, então ela continua recusada.

## O que a atividade não inclui

- Busca no servidor: motivo: o Firestore não tem busca por texto; complexo demais agora.

### Considerado para o futuro (P2)

- Índice de busca por título, se as contas passarem de algumas centenas de baralhos.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | N/A: nenhuma dúvida aberta | dev | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Página contra as regras reais | integração | CA01, CA02, CA05 | No emulador, listar com 3, 50, 51 e 55 baralhos e pedir 51 direto | Listas completas; o pedido de 51 é recusado |
| CT02 | Busca fora da página carregada | manual | CA03, CA04 | Com 55 baralhos, buscar "aula 55", carregar mais e buscar de novo; buscar um nome inexistente | Oferece carregar, depois acha; no fim, mensagem de não encontrado |

## URL Complementar

- Documentação técnica: N/A
- Protótipo / mockup: N/A, não há interface nova
- Discussões relacionadas: CT58 do roteiro de validação
- Referências de design: N/A
- Requisitos originais: [detalhes do baralho e melhorias da partida](2026-12-29_feat-edicao-metadados-baralho-e-quick-wins-partida-imagens.md), [validação manual](../2026-12-25_chore-validacao-manual-das-features.md)
- Issue / PR relacionado: a preencher
