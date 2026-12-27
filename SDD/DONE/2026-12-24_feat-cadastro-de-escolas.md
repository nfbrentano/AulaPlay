# [FEAT] Cadastro de escolas e ligação com professores

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `schools-admin.test.ts`, `test-firestore-rules.mjs` (165 ok, incluindo todos os cenários de `/schools` e `schoolIds`), `typecheck`, `lint`, 501 testes unitários e `build:static` passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: entrega de e-mail real no reenvio de convite (`CA08` / `CT12`) e auditoria com leitor de tela real em pt-BR/en-US (`CA10` / `CT13`).
> **Validação:** regras no emulador do Firestore (50 cenários), testes unitários e percurso no navegador com 61 professores. Pendente no CA08: reenviar um convite de verdade a um professor ligado a escola (conferido só pela leitura do código). Pendente no CA10: ouvir com um leitor de tela real (teclado, nomes e tamanhos conferidos).
> **Teste no emulador (2026-12-25):** Build estático do código da `main` (sem o PR 26), Firebase emulado, navegador do computador; celular emulado em 375x812. CA08: entrar, desativar, reativar, reenviar o convite e concluir o cadastro mantiveram a ligação com a escola; falta a entrega de um e-mail real. CA10: criar, renomear, desativar e ligar pelo teclado passaram em pt-BR; em en-US foram conferidos os nomes dos botões e o erro de nome repetido. Falta o leitor de tela, incluindo conferir se ele anuncia a faixa de sucesso ou erro, que só é criada na hora da mensagem. Observação: criar professor pelo painel não funciona no emulador, porque a autenticação secundária não se conecta a ele.

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que o administrador geral cadastre escolas e ligue cada professor a uma ou mais delas.
- **Problema e evidência:** Não existe escola no app: nem nas regras do banco, nem no cadastro do professor. Além disso, a administração carrega só os 50 professores mais recentes, sem como ver os demais.
- **Impacto de não fazer:** A biblioteca da escola e a chave de IA por escola não podem ser feitas, porque ambas dependem deste cadastro.
- **Para quem é destinado:** Administrador geral.
- **História de usuário:** Como administrador, quero cadastrar as escolas e dizer em quais cada professor trabalha, para separar depois os jogos e o consumo de IA de cada uma.
- **Como saberemos que deu certo:** O administrador cadastra uma escola e liga um professor a ela em menos de 1 minuto, e consegue encontrar qualquer professor cadastrado.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Aba "Escolas" na administração, com todas as escolas em ordem alfabética | P0 | CA01 |
| RF02 | Criar e renomear escola. Nome vazio ou repetido é recusado, sem diferenciar maiúsculas, acentos e espaços | P0 | CA01, CA02 |
| RF03 | Desativar e reativar escola, sem perder as ligações | P0 | CA03 |
| RF04 | Ligar um professor a até 10 escolas e desfazer a ligação, na lista de professores | P0 | CA04, CA05 |
| RF05 | "Carregar mais" e busca por nome ou e-mail na lista de professores | P0 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Só o administrador cria, lê e altera escolas e muda as escolas de um professor. A regra vale no banco | P0 | CA07 |
| RNF02 | Login, convite, desativação e chaves atuais continuam iguais, inclusive para perfis sem escola | P0 | CA08 |
| RNF03 | Se as escolas não carregarem, professores e chaves continuam disponíveis | P0 | CA09 |
| RNF04 | Utilizável por teclado, com alvos de 44 px, em pt-BR e em en-US | P0 | CA10 |

### Dependências técnicas

- `firestore.rules`: coleção `/schools` e campo `schoolIds` no perfil do professor, alterado só pelo administrador
- **Ligação no perfil do professor:** as regras já leem esse perfil para saber se a conta está ativa, então a escola não exige outra leitura. Excluir o professor também remove as ligações
- `apps/lousa-viva/src/lib/admin-firestore.ts` e `apps/lousa-viva/src/components/AdminClient.tsx`
- Não exige índice novo nem Cloud Functions
- **Publicação:** as regras precisam estar no ar antes do app, como já faz a publicação automática

### Recursos necessários

- Emulador do Firestore e do login, só para testes locais
- Autorização do PO para publicar

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o administrador na aba "Escolas", quando cria uma escola, então ela aparece na lista, em ordem alfabética.
- [x] **CA02:** Dado a escola "Colégio São José", quando tento criar ou renomear outra para " colegio sao jose ", ou para um nome vazio, então sou impedido, com o motivo. Mudar só a grafia da própria escola é permitido.
- [x] **CA03:** Dado uma escola com professores, quando a desativo, então ela fica marcada como desativada e não é oferecida para novas ligações. Ao reativar, as ligações continuam.
- [x] **CA04:** Dado um professor, quando o ligo a duas escolas e desfaço uma, então a lista mostra só a outra, também depois de recarregar a página.
- [x] **CA05:** Dado um professor com 10 escolas, quando tento ligá-lo à 11ª, então sou impedido, com o motivo.
- [x] **CA06:** Dado 60 professores, quando toco em "Carregar mais", então vejo todos, sem repetição, e encontro o mais antigo pela busca. Enquanto houver mais a carregar, a busca avisa que olhou só os carregados.
- [x] **CA07:** Dado um visitante ou um professor, quando tenta ler ou gravar uma escola, ou mudar as próprias escolas direto no banco, então as regras negam.
- [ ] **CA08:** Dado um professor ligado a uma escola, quando entra no app, é desativado, reativado ou recebe o convite de novo, então tudo funciona e as escolas continuam.
- [x] **CA09:** Dado uma falha ao carregar as escolas, quando abro a administração, então vejo professores e chaves, e um aviso sobre as escolas.
- [ ] **CA10:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando crio, renomeio, desativo e ligo professores, então concluo tudo e ouço o resultado.

## O que a atividade não inclui

- Biblioteca e chave de IA por escola: motivo: têm SDDs próprios, e este cadastro é a base delas
- Mostrar ao professor as suas escolas: motivo: só faz sentido junto com a biblioteca ou com a chave
- Escolher a escola no convite: motivo: o convidado já aparece na lista e pode ser ligado em seguida
- Excluir escola: motivo: desativar atende e não deixa ligações perdidas
- Administrador por escola: motivo: decisão do PO

### Considerado para o futuro (P2)

- Ver a lista de professores de uma escola
- Ligar vários professores de uma vez

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | Um professor pode ter mais de uma escola? | PO | Sim | Sim | 2026-12-24 |
| D02 | Quem cuida das escolas? | PO | Sim | Só o administrador geral | 2026-12-24 |
| D03 | O limite de 10 escolas por professor atende? | PO | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Nome da escola | unit | CA01, CA02 | Criar e renomear com nomes vazios, repetidos e com outra grafia | Repetido e vazio recusados |
| CT02 | Paginação dos professores | unit + manual (emulador) | CA06 | Carregar 60 professores e buscar o mais antigo | Todos, sem repetição |
| CT03 | Regras de acesso | integração (emulador) | CA05, CA07, CA08 | Ler e gravar como visitante, professor e administrador; entrar com perfil ligado a escola | Só o permitido passa |
| CT04 | Percurso do administrador | manual (emulador) | CA01, CA02, CA03, CA04, CA05 | Criar, renomear, desativar, reativar, ligar, desligar e recarregar | Estados corretos |
| CT05 | Reenvio de convite | manual | CA08 | Reenviar convite de professor ligado a escola | Escolas mantidas na lista |
| CT06 | Falha ao carregar escolas | unit + manual (emulador) | CA09 | Negar a leitura de escolas | Professores visíveis e aviso |
| CT07 | Acessibilidade e idiomas | manual | CA10 | Percorrer com teclado nos dois idiomas e conferir nomes e tamanhos | Tudo alcançável e anunciado |

## URL Complementar

- Documentação técnica: `firestore.rules`, `apps/lousa-viva/scripts/test-firestore-rules.mjs`
- Protótipo / mockup: N/A: segue as abas e listas atuais da administração
- Discussões relacionadas: `SDD/2026-12-24_feat-biblioteca-da-escola.md` (RF01, RF02), `SDD/2026-12-24_feat-chave-de-ia-por-escola.md`
- Referências de design: `apps/lousa-viva/src/components/AdminClient.tsx`
- Requisitos originais: pedido do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR
