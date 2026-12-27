# [FEAT] Biblioteca da escola

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26 em `chore/fechar-entrega-sdds-e-testes`: `typecheck`, `lint`, 501 testes unitários, `build:static`, `test-firestore-rules.mjs` (165 ok) e `school-library.emulator.test.ts` (11/11, incluindo 200 publicações e rollback) passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: atualização/retirada e isolamento de outra escola em produção (`CT14` complementar), regressão completa de importação/pastas/favoritos sem escola (`CA20` / `CT16`), leitor de tela real pt-BR/en-US (`CA21` / `CT11`), exclusão real de conta em produção (`CA23` / `CT17`, bloqueada por Cloud Functions API HTTP 403 — D01) e resposta do PO em D07.
> **Validação:** PRs #29, #31, #35, #38, #41 e #43 integrados na `main` (`SDD/DONE/2026-12-25_fix-pendencias-biblioteca-da-escola.md`); correção do menu Opções nos resultados no PR #44 (`641f35d`, concluída em `SDD/DONE/2026-12-25_fix-menu-opcoes-resultados.md`). No PR #43: `typecheck`, `eslint`, 491 testes unitários, `test-firestore-rules.mjs` (`Todas as regras ok`) e `school-library.emulator.test.ts` (11/11, incluindo 200 publicações e reenvio após troca de título) passaram. Em 2026-12-25/26, foram validados em produção (macOS, Chrome desktop e `iPhone SE 375×667`): escola vazia, publicação na hora, visão autor vs. colega, busca vazia + "Limpar filtros", curtir/curtido, uso único após jogar+copiar, prévia de publicação da cópia, do reforço direto e da tradução (`The Place of Now (EN)`) com `Autor original`, isolamento do histórico do autor (`NF` não vê partidas de `NB`), aviso de falha Offline ao salvar resultado + `Tentar de novo`, aviso de problema no Admin, desativação/reativação de escola e estado sem escola ativa. Exportações PPTX e PDF conferidas visualmente; a exportação/importação JSON com `originalAuthor` segue coberta por testes unitários (sem botão JSON na UI desde `SDD/DONE/2026-12-15_remover-export-json-e-mencao-gemini-tela.md`). Seguem pendentes: atualização/retirada e isolamento de outra escola (CT14 complementar), regressão completa sem escola (CA20), teclado/leitor de tela real pt-BR/en-US (CA21 / CT11), exclusão real em produção (CA23 / CT17, bloqueada por D01) e resposta do PO em D07.

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que professores publiquem jogos em uma biblioteca da sua escola e que os colegas encontrem, vejam, joguem e copiem esses jogos.
- **Problema e evidência:**
  - **Baralhos isolados:** `firestore.rules` só permite que o dono leia os próprios baralhos. Para passar um jogo a um colega, é preciso exportar um arquivo, enviar por fora e importar.
  - **Escolas sem uso para o professor:** o cadastro de escolas e a ligação com professores já existem (`SDD/2026-12-24_feat-cadastro-de-escolas.md`, PR 20), mas só o administrador os vê.
  - **Já foi adiado:** `SDD/DONE/2026-12-22_baralhos-favoritos-e-pastas.md` deixou o compartilhamento entre contas para outra atividade, por exigir um modelo de permissão próprio.
- **Impacto de não fazer:** Professores da mesma série refazem o mesmo jogo, e o uso de IA e de tempo se repete a cada turma.
- **Para quem é destinado:** Professor com login ligado a pelo menos uma escola, e o administrador geral.
- **História de usuário:** Como professor, quero usar e adaptar um jogo que um colega da minha escola já fez, para preparar a aula em menos tempo.
- **Como saberemos que deu certo:** Em um mês de uso por uma escola, pelo menos 30% dos professores ativos usam um jogo de um colega. Encontrar e abrir um jogo leva até 2 minutos.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF03 | Tela "Biblioteca", com os jogos de uma escola ativa por vez, entre as escolas em que o professor está. Quem tem mais de uma alterna entre elas, e a última escolhida fica marcada no aparelho | P0 | CA01, CA02, CA03, CA04, CA05 |
| RF04 | Publicar um jogo salvo em uma ou mais das suas escolas, com uma publicação separada em cada uma. Cópias também podem ser publicadas, e mostram quem publicou e o autor original. Antes, a tela mostra o que será visto, com o nome do autor, lembra, em um texto curto do app, de não incluir dados de alunos nem material sem permissão de uso e avisa quais imagens não aparecerão | P0 | CA06, CA07 |
| RF05 | A publicação é uma cópia. Mudar ou apagar o original não altera a biblioteca. O autor usa "Atualizar na biblioteca", que atualiza de uma vez as publicações das escolas em que ainda está e mantém curtidas e usos | P0 | CA08, CA09 |
| RF06 | A publicação aparece na hora, sem aprovação. O autor e o administrador podem retirá-la, escola por escola | P0 | CA06, CA10 |
| RF07 | Ver as perguntas, alternativas, respostas e explicações antes de usar | P0 | CA11 |
| RF08 | "Copiar para mim" cria um jogo próprio na conta, com novo identificador e o nome do autor original, mantido ao editar, salvar, exportar e importar. A cópia não muda se o original for atualizado ou retirado | P0 | CA12 |
| RF09 | "Jogar" abre o jogo direto no lobby, com novo identificador e sem criar baralho. Salvar ali, inclusive uma tradução, sempre cria uma cópia. O reforço pedido nos resultados continua salvando um baralho próprio, com o autor original. O resultado fica só no histórico de quem jogou, e se não puder ser salvo o professor é avisado | P1 | CA13 |
| RF10 | Busca por título e filtros por disciplina, ano e habilidade BNCC, combináveis, em toda a biblioteca da escola. Busca e disciplina não diferenciam maiúsculas, acentos e espaços | P1 | CA14 |
| RF11 | Ordenar por "Mais recentes" (padrão), "Mais usados" ou "Mais curtidos", 20 por vez, com "Carregar mais" | P1 | CA15 |
| RF12 | "Usos" conta quantos colegas diferentes copiaram ou começaram a jogar. Cada professor conta uma vez por publicação (uma por escola), e o autor não conta | P1 | CA16 |
| RF13 | Curtir e descurtir, uma vez por professor. O autor não curte o próprio jogo. Só o total aparece | P1 | CA17 |
| RF14 | "Avisar um problema", com motivo (conteúdo errado, impróprio, direito autoral, dados pessoais ou outro). Cada professor tem um aviso aberto por publicação, e avisar de novo troca o motivo. O administrador vê os avisos e pode retirar o jogo ou encerrar o aviso | P0 | CA18 |
| RF15 | Professor sem escola vê uma explicação e a orientação de falar com o administrador | P0 | CA04 |
| RF16 | Só jogo completo e dentro do tamanho (até 145.000 caracteres) é publicado, inteiro ou nada. É incompleta a pergunta sem enunciado, com alternativa vazia, sem resposta certa ou com o texto padrão do app ("Pergunta sem título", "Opção A"). Em caso de erro, o motivo aparece | P0 | CA22 |
| RF17 | Os jogos de quem sai da escola ou é desativado continuam na biblioteca. Na exclusão da conta, a administração troca o nome por "Autor removido" antes de excluir, e não exclui se a troca falhar. A troca vale também onde a pessoa aparece como autor original, inclusive em publicações feitas depois da exclusão. As cópias na conta de cada professor mantêm o nome | P1 | CA23 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Só professores ativos da escola e o administrador leem a biblioteca dela. A regra vale no banco, não só na tela. Alunos e visitantes nunca têm acesso | P0 | CA19 |
| RNF02 | Só autor e administrador alteram ou retiram uma publicação. Ninguém publica em nome de outro nem muda contadores à mão | P0 | CA16, CA19 |
| RNF03 | A publicação leva só o jogo e os nomes e identificadores de quem publicou e do autor original. E-mail, resultados, turmas e dados de alunos nunca vão junto | P0 | CA07 |
| RNF04 | A lista não carrega as perguntas de cada jogo, só os dados do cartão. Cada consulta traz no máximo 50 itens | P0 | CA15 |
| RNF05 | Não cria nem altera Cloud Functions, que não fazem parte da publicação automática atual | P0 | CA16, CA23 |
| RNF06 | Baralhos, pastas, favoritos e contas atuais continuam iguais. Sem escola cadastrada, o app funciona como hoje | P0 | CA20 |
| RNF07 | Utilizável por teclado, com alvos de 44 px, em pt-BR e em en-US | P0 | CA21 |

### Dependências técnicas

- `firestore.rules`: publicações por escola (`/schools/{schoolId}/publications`), com conteúdo, curtidas, usos e avisos. O professor passa a ler as próprias escolas, hoje só do administrador, mas não a lista de colegas. A ligação já está no perfil (`schoolIds`)
- **Filtros e ordenação:** o banco só ordena. Busca e filtros são aplicados no app, percorrendo a biblioteca aos poucos, o que dispensa índices combinados
- **Contadores:** como o navegador grava direto no banco, o total de usos e de curtidas precisa mudar junto com o registro único de cada professor, com a regra conferindo os dois
- **Busca por título:** o Firestore não busca por parte do texto. Proposta igual à do histórico: buscar aos poucos e mostrar até onde procurou. A comparação usa `normalizeForSearch`, de `apps/lousa-viva/src/lib/schools-firestore.ts`
- `apps/lousa-viva/src/lib/admin-firestore.ts` e `apps/lousa-viva/src/components/AdminClient.tsx`: avisos, retirada de jogos e troca do nome do autor, escola por escola, antes da exclusão. Também registra o identificador do autor excluído, para que uma cópia antiga publicada depois já saia como "Autor removido"
- `packages/contracts`: campo opcional com o nome e o identificador do autor original no jogo. `deck-portability.ts` remonta o jogo só com os campos conhecidos e precisa mantê-lo
- `apps/lousa-viva/src/lib/teacher-firestore.ts` e `deck-portability.ts`: publicar, copiar e trocar o identificador. Hoje, acima de 145.000 caracteres, baralho e sessão deixam de ser salvos sem aviso; isso não pode se repetir na biblioteca nem no resultado do RF09
- `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`, `LauncherClient.tsx`, `LobbyClient.tsx` e `ResultsClient.tsx`: publicar, situação do jogo, entrada da biblioteca, salvar e reforço
- **Imagens:** o jogo guarda só o endereço da imagem, e a política de segurança do site (`firebase.json`) só exibe imagens do próprio site, embutidas ou do Google. As demais não aparecem nem para o autor, e uma imagem que exija acesso do autor não aparece para os colegas
- **Relação com outros SDDs:** `SDD/2026-12-24_feat-verdadeiro-ou-falso-e-criar-do-zero.md` define pergunta incompleta. Se for entregue antes, a publicação usa a mesma regra; se não, a validação do RF16 é feita aqui. `SDD/2026-12-24_feat-historico-completo-de-partidas.md` define o registro das partidas
- **Base compartilhada:** os antigos RF01 e RF02 desta spec (cadastro e ligação) passaram para o SDD de cadastro, e a numeração daqui foi mantida. `SDD/2026-12-24_feat-cadastro-de-escolas.md` está implementado, com CA08 e CA10 ainda por validar. A escolha da escola (RF03) também é usada por `SDD/2026-12-24_feat-chave-de-ia-por-escola.md`
- **Publicação:** regras e índices antes do app

### Recursos necessários

- Emulador do Firestore com 2 escolas, 60 professores e 200 publicações
- Lista das escolas e dos professores de cada uma, fornecida pelo PO
- Autorização do PO para publicar regras e índices em produção

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado um professor ligado a duas escolas, quando abre a biblioteca, então pode ver a de cada uma.
- [x] **CA02:** Dado uma escola desativada, quando um professor dela abre a biblioteca, então ela não aparece e ninguém publica nela. Reativada, os jogos voltam como estavam.
- [x] **CA03:** Dado um professor desligado de uma escola, quando abre a biblioteca, então não tem mais acesso à dela, mas mantém as cópias que fez.
- [x] **CA04:** Dado um professor sem escola, quando abre a biblioteca, então vê a orientação. Dado uma escola sem jogos, então vê o convite para publicar o primeiro.
- [x] **CA05:** Dado um professor de duas escolas, quando alterna entre elas, então vê só os jogos da escolhida, e a escolha continua ao voltar.
- [x] **CA06:** Dado um jogo salvo e completo, quando confirmo a publicação em uma ou duas das minhas escolas, então os colegas de cada uma o veem na hora, com o meu nome e, se for uma cópia, também o do autor original. Uma escola não escolhida não vê.
- [x] **CA07:** Dado a tela de publicação, quando reviso antes de confirmar, então vejo exatamente o que será publicado e quais imagens não aparecerão. O dado gravado não contém e-mail, turma, resultados nem alunos.
- [x] **CA08:** Dado um jogo publicado, quando mudo ou apago o original, então a biblioteca não muda. Meu jogo mostra que há alterações não publicadas.
- [x] **CA09:** Dado um jogo publicado em duas escolas com alterações não publicadas, quando toco em "Atualizar na biblioteca", então os colegas das duas veem a nova versão, cada publicação mantém as suas curtidas e usos, e as cópias já feitas não mudam.
- [x] **CA10:** Dado uma publicação minha em duas escolas, quando confirmo a retirada em uma, então ela some só daquela. Dado a de um colega, então não vejo essa opção, e só o administrador consegue retirá-la.
- [x] **CA11:** Dado um jogo na biblioteca, quando abro a prévia, então vejo todas as perguntas, com as respostas certas marcadas, sem criar nada na minha conta.
- [x] **CA12:** Dado um jogo de um colega, quando copio, então ele aparece nos meus baralhos com o nome do autor original, que continua depois de editar, salvar, exportar e importar. Editar a cópia não muda a biblioteca, e a cópia continua se a publicação for retirada.
- [x] **CA13:** Dado um jogo de um colega, quando toco em "Jogar", então o lobby abre sem criar baralho. A partida fica no meu histórico, e o autor não a vê. Se salvo edições ou uma tradução, ou peço um reforço, é criado um baralho meu com o autor original. Se o resultado não puder ser salvo, sou avisado. *(Validado em produção em 2026-12-25/26: jogar pela biblioteca, histórico salvo só em `NB` e ausente em `NF`, tradução no lobby criando `The Place of Now (EN)` e reforço direto com `Autor original: nfgbrentano`, e falha Offline exibindo aviso + `Tentar de novo`.)*
- [x] **CA14:** Dado 200 jogos, quando filtro por Ciências, 7º ano e um código BNCC, ou busco parte do título, então acho também os que ainda não estavam na tela, mesmo que a disciplina esteja escrita como "ciencias". Sem resultado, vejo que toda a biblioteca foi verificada.
- [x] **CA15:** Dado cada ordenação, quando toco em "Carregar mais" até o fim, então vejo todos os jogos, sem repetição, e a lista não baixa as perguntas.
- [x] **CA16:** Dado que copio e jogo o mesmo jogo várias vezes, quando vejo os usos, então conto uma vez. O autor não conta, e uma tentativa de gravar o total direto no banco é negada.
- [x] **CA17:** Dado um jogo de um colega, quando curto, descurto e curto de novo, inclusive em dois aparelhos, então o total sobe só 1. No meu próprio jogo, não há botão de curtir.
- [x] **CA18:** Dado um problema em um jogo, quando envio o aviso com o motivo, então o administrador o vê, com jogo e escola, e pode retirar ou encerrar. Se aviso de novo com o aviso aberto, o motivo é trocado, sem duplicar. O autor não vê quem avisou.
- [x] **CA19:** Dado um visitante, um aluno, uma conta desativada ou um professor de outra escola, quando tenta ler, publicar, alterar ou retirar direto no banco, então as regras negam.
- [ ] **CA20:** Dado uma instalação sem escolas, quando uso o app, então importação, baralhos, pastas, favoritos e jogos funcionam como hoje. *(Sem regressão nos testes unitários; estado sem escola ativa validado em produção em 2026-12-26 com `São Miguel` desativada. Falta regressão manual completa de importação, pastas e favoritos — CT16.)*
- [ ] **CA21:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando busco, vejo, copio, curto e publico, então concluo tudo e ouço os resultados. *(Alvos de 44 px corrigidos nas abas do admin e chaves pt-BR/en-US alinhadas; falta ouvir com leitor de tela real — CT11.)*
- [x] **CA22:** Dado um jogo com pergunta incompleta (inclusive com texto padrão do app), acima do tamanho permitido, ou uma falha de rede, quando publico, então vejo o motivo e nada fica publicado pela metade.
- [ ] **CA23:** Dado um autor desativado, desligado da escola ou excluído, quando um colega abre a biblioteca, então os jogos dele continuam disponíveis, e no caso da exclusão o nome é trocado por "Autor removido", também onde a pessoa é autora original, inclusive se um colega publicar uma cópia depois. As cópias nas contas não mudam. Se a troca do nome falhar, a conta não é excluída e o administrador vê o motivo. *(Lógica e rollback visível testados; exclusão real em produção bloqueada por API de Cloud Functions desabilitada em `aulaplay-web` — CT17 / D01.)*

## O que a atividade não inclui

- Cadastro de escolas e ligação com professores: motivo: já entregue em SDD próprio
- Administrador por escola: motivo: decisão do PO. O administrador geral cuida de todas
- Aprovação antes de publicar: motivo: decisão do PO. Há retirada e aviso de problema
- Biblioteca pública ou entre escolas: motivo: exige moderação e regras de direito autoral próprias
- Edição por mais de um professor no mesmo jogo: motivo: complexo demais agora; a cópia atende
- Comentários entre professores: motivo: exige moderação
- Compartilhar resultados de turmas: motivo: envolve dados de alunos
- Professor pedir para entrar em uma escola: motivo: o administrador já cadastra cada professor
- Guardar as imagens dos jogos: motivo: depende da iniciativa de imagens nas perguntas

### Considerado para o futuro (P2)

- Avisar quem copiou que há uma versão nova
- Pastas da biblioteca, como "Avaliações do 6º ano"
- Mostrar à coordenação os jogos mais usados por disciplina

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O que é "a escola"? | PO | Sim | Várias escolas, cada uma com a sua biblioteca | 2026-12-24 |
| D02 | Um professor pode ter mais de uma escola? | PO | Sim | Sim | 2026-12-24 |
| D03 | Quem cuida das escolas? | PO | Sim | Só o administrador geral | 2026-12-24 |
| D04 | A publicação acompanha o original? | PO | Sim | Não, é uma cópia, com "Atualizar na biblioteca" | 2026-12-24 |
| D05 | Precisa de aprovação? | PO | Sim | Não; autor e administrador podem retirar | 2026-12-24 |
| D06 | O que mais entra? | PO | Sim | Filtros, mais usados, jogar sem copiar e curtir | 2026-12-24 |
| D07 | O que fazer com os jogos de quem sai da escola? A proposta é manter, como no CA23, com retirada pelo administrador se for preciso | PO | Não | | |
| D08 | Quem escreve o texto sobre direito autoral e dados pessoais exibido ao publicar? A proposta é um texto curto do app, revisado pela escola | PO | Não | Texto curto do app, em pt-BR e en-US, revisado depois pela escola | 2026-12-25 |
| D09 | Publicar em várias escolas gera um registro ou um por escola? | dev | Sim | Um por escola, com curtidas e usos separados | 2026-12-25 |
| D10 | Como remover o nome do autor excluído sem mudar Cloud Functions? | dev | Sim | A administração troca o nome antes de excluir | 2026-12-25 |
| D11 | O reforço de um jogo da biblioteca salva um baralho próprio, como hoje? A proposta é sim, com o autor original | PO | Não | Sim, com o autor original | 2026-12-25 |
| D12 | As cópias já feitas mantêm o nome de um autor excluído? A proposta é manter, por estarem na conta de quem copiou | PO | Não | Mantêm; só a biblioteca passa a mostrar "Autor removido" | 2026-12-25 |
| D13 | Uma cópia pode ser publicada por quem copiou? A proposta é permitir, mostrando também o autor original | PO | Não | Sim, mostrando quem publicou e o autor original | 2026-12-25 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Acesso por escola | integração (emulador) + e2e | CA01, CA02, CA03 | Com um professor em duas escolas, desativar e reativar uma e desligá-lo de outra | Acesso muda conforme a ligação |
| CT02 | Estados da biblioteca | e2e | CA04, CA05 | Abrir sem escola, com escola vazia e com duas escolas | Orientação certa; escolha lembrada |
| CT03 | Publicar | integração + e2e | CA06, CA07 | Publicar em uma e em duas escolas; inspecionar o dado gravado | Visível só onde publicado; sem dados a mais |
| CT04 | Atualizar e retirar | integração | CA08, CA09, CA10 | Editar, atualizar, apagar o original e retirar; repetir como colega e administrador | Cópias e contadores preservados; permissões certas |
| CT05 | Ver, copiar e jogar | e2e | CA11, CA12, CA13 | Abrir a prévia, copiar, editar, exportar e importar; jogar, salvar edições e tradução, pedir reforço e forçar falha ao salvar o resultado | Nada criado sem pedido; autor original mantido; o jogo do colega nunca muda |
| CT06 | Busca e ordenação | integração (emulador) | CA14, CA15 | Com 200 jogos, combinar filtros, buscar o mais antigo e percorrer cada ordenação | Sem falta nem repetição; sem baixar perguntas |
| CT07 | Contadores | integração (emulador) | CA16, CA17 | Copiar e jogar 5 vezes; curtir de dois aparelhos ao mesmo tempo; forçar o total no banco | Uma contagem por professor; fraude negada |
| CT08 | Avisar um problema | integração + e2e | CA18 | Enviar aviso, repetir, retirar e encerrar | Administrador informado; autor não vê quem avisou |
| CT09 | Regras de acesso | integração (emulador) | CA19 | Testar cada operação como visitante, aluno, conta desativada, professor de outra escola e colega | Só o permitido passa |
| CT10 | Regressão | e2e | CA20 | Sem escolas, usar importação, baralhos, pastas e jogo | Igual a hoje |
| CT11 | Falhas ao publicar | integração | CA22 | Publicar incompleto, acima do tamanho e sem rede no meio | Motivo exibido; nada pela metade |
| CT12 | Saída do professor | integração | CA23 | Desativar, desligar e excluir um autor com jogos em duas escolas e cópias publicadas por colegas; publicar uma cópia antiga depois da exclusão; forçar falha na troca do nome | Jogos mantidos; nome removido; com falha, a conta não é excluída |
| CT13 | Acessibilidade e idiomas | manual | CA21 | Percorrer tudo com teclado e leitor de tela, nos dois idiomas | Ações concluídas e anunciadas |

## URL Complementar

- Documentação técnica: `firestore.rules`, `apps/lousa-viva/src/lib/teacher-firestore.ts`, `apps/lousa-viva/src/lib/admin-firestore.ts`, `docs/deploy-producao.md`
- Protótipo / mockup: a produzir na revisão, por ser uma tela nova; anexar aqui a opção aprovada
- Discussões relacionadas: `SDD/2026-12-24_feat-cadastro-de-escolas.md`, `SDD/DONE/2026-12-22_baralhos-favoritos-e-pastas.md`, `SDD/DONE/2026-12-22_convite-conclusao-cadastro-por-email.md`
- Referências de design: cartões de baralho em `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`
- Requisitos originais: levantamento de features e respostas do PO em 2026-12-24
- Issue / PR relacionado: PR #29, PR #31, PR #35, PR #38, PR #41, PR #43 (`2f6868c`); correção de layout nos resultados no PR #44 (`641f35d`); `SDD/DONE/2026-12-25_fix-pendencias-biblioteca-da-escola.md`
