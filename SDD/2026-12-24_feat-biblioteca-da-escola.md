# [FEAT] Biblioteca da escola

> **Status:** Em revisão
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-24

## Detalhes da Atividade

- **O que precisa ser feito:** Permitir que professores publiquem jogos em uma biblioteca da sua escola e que os colegas encontrem, vejam, joguem e copiem esses jogos.
- **Problema e evidência:**
  - **Baralhos isolados:** `firestore.rules` só permite que o dono leia os próprios baralhos. Para passar um jogo a um colega, é preciso exportar um arquivo, enviar por fora e importar.
  - **Escola não existe no app:** todos os professores cadastrados formam um grupo só. Não há campo, cadastro nem regra que separe escolas.
  - **Já foi adiado:** `SDD/DONE/2026-12-22_baralhos-favoritos-e-pastas.md` deixou o compartilhamento entre contas para outra atividade, por exigir um modelo de permissão próprio.
  - **Nem todo professor aparece na administração:** a tela carrega no máximo 50 professores por consulta, sem como ver os demais. Ligar professores a escolas depende de encontrar todos.
- **Impacto de não fazer:** Professores da mesma série refazem o mesmo jogo, e o uso de IA e de tempo se repete a cada turma.
- **Para quem é destinado:** Professor com login ligado a pelo menos uma escola, e o administrador geral.
- **História de usuário:** Como professor, quero usar e adaptar um jogo que um colega da minha escola já fez, para preparar a aula em menos tempo.
- **Como saberemos que deu certo:** Em um mês de uso por uma escola, pelo menos 30% dos professores ativos usam um jogo de um colega. Encontrar e abrir um jogo leva até 2 minutos.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | O administrador geral cria, renomeia, desativa e reativa escolas | P0 | CA01, CA02 |
| RF02 | O administrador liga um professor a uma ou mais escolas e desfaz a ligação, com acesso a todos os professores cadastrados | P0 | CA01, CA03 |
| RF03 | Tela "Biblioteca", com os jogos de uma escola por vez. Quem tem mais de uma alterna entre elas, e a última escolhida fica marcada no aparelho | P0 | CA04, CA05 |
| RF04 | Publicar um jogo salvo em uma ou mais das suas escolas. Antes, a tela mostra o que será visto, com o nome do autor, e lembra de não incluir dados de alunos nem material sem permissão de uso | P0 | CA06, CA07 |
| RF05 | A publicação é uma cópia. Mudar ou apagar o original não altera a biblioteca. O autor usa "Atualizar na biblioteca", que mantém curtidas e usos | P0 | CA08, CA09 |
| RF06 | A publicação aparece na hora, sem aprovação. O autor e o administrador podem retirá-la | P0 | CA06, CA10 |
| RF07 | Ver as perguntas, alternativas, respostas e explicações antes de usar | P0 | CA11 |
| RF08 | "Copiar para mim" cria um jogo próprio na conta, com novo identificador e a indicação do autor original. A cópia não muda se o original for atualizado ou retirado | P0 | CA12 |
| RF09 | "Jogar" abre o jogo direto no lobby, sem criar cópia. Salvar edições feitas ali cria uma cópia. O resultado fica só no histórico de quem jogou | P1 | CA13 |
| RF10 | Busca por título e filtros por disciplina, ano e habilidade BNCC, combináveis, em toda a biblioteca da escola | P1 | CA14 |
| RF11 | Ordenar por "Mais recentes" (padrão), "Mais usados" ou "Mais curtidos", 20 por vez, com "Carregar mais" | P1 | CA15 |
| RF12 | "Usos" conta quantos colegas diferentes copiaram ou começaram a jogar. Cada professor conta uma vez por publicação, e o autor não conta | P1 | CA16 |
| RF13 | Curtir e descurtir, uma vez por professor. O autor não curte o próprio jogo. Só o total aparece | P1 | CA17 |
| RF14 | "Avisar um problema", com motivo (conteúdo errado, impróprio, direito autoral, dados pessoais ou outro). O administrador vê os avisos e pode retirar o jogo ou encerrar o aviso | P0 | CA18 |
| RF15 | Professor sem escola vê uma explicação e a orientação de falar com o administrador | P0 | CA04 |
| RF16 | Só jogo completo e dentro do tamanho é publicado, inteiro ou nada. Em caso de erro, o motivo aparece | P0 | CA22 |
| RF17 | Os jogos de quem sai da escola ou é desativado continuam na biblioteca. Se a conta for excluída, o nome do autor é removido | P1 | CA23 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Só professores ativos da escola e o administrador leem a biblioteca dela. A regra vale no banco, não só na tela. Alunos e visitantes nunca têm acesso | P0 | CA19 |
| RNF02 | Só autor e administrador alteram ou retiram uma publicação. Ninguém publica em nome de outro nem muda contadores à mão | P0 | CA16, CA19 |
| RNF03 | A publicação leva só o jogo e o nome do autor. E-mail, resultados, turmas e dados de alunos nunca vão junto | P0 | CA07 |
| RNF04 | A lista não carrega as perguntas de cada jogo, só os dados do cartão. Cada consulta traz no máximo 50 itens | P0 | CA15 |
| RNF05 | Funciona sem Cloud Functions, que não fazem parte da publicação automática atual | P0 | CA16 |
| RNF06 | Baralhos, pastas, favoritos e contas atuais continuam iguais. Sem escola cadastrada, o app funciona como hoje | P0 | CA20 |
| RNF07 | Utilizável por teclado, com alvos de 44 px, em pt-BR e em en-US | P0 | CA21 |

### Dependências técnicas

- `firestore.rules`: coleções novas para escolas, ligação de professores, publicações, conteúdo, curtidas, usos e avisos. O professor precisa poder ler as próprias escolas, mas não a lista de colegas
- `firestore.indexes.json`: índices para as ordenações combinadas com os filtros
- **Contadores:** como o navegador grava direto no banco, o total de usos e de curtidas precisa mudar junto com o registro único de cada professor, com a regra conferindo os dois
- **Busca por título:** o Firestore não busca por parte do texto. Proposta igual à do histórico: buscar aos poucos e mostrar até onde procurou
- `apps/lousa-viva/src/lib/admin-firestore.ts` e `apps/lousa-viva/src/components/AdminClient.tsx`: cadastro de escolas, ligações, avisos e "Carregar mais" na lista de professores
- `functions/src/index.ts`: excluir um professor remove hoje só o cadastro dele. A exclusão precisa tratar as publicações e as ligações com escolas
- `apps/lousa-viva/src/lib/teacher-firestore.ts` e `deck-portability.ts`: publicar, copiar e trocar o identificador. A falha silenciosa acima de 145.000 caracteres não pode se repetir aqui
- `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`, `LauncherClient.tsx` e `LobbyClient.tsx`: publicar, situação do jogo e entrada da biblioteca
- **Imagens:** o jogo guarda só o endereço da imagem. Se ela exigir acesso do autor, os colegas não a verão; a prévia antes de publicar deve avisar que imagens podem não aparecer
- **Relação com outros SDDs:** `SDD/2026-12-24_feat-verdadeiro-ou-falso-e-criar-do-zero.md` define pergunta incompleta, que não pode ser publicada, e `SDD/2026-12-24_feat-historico-completo-de-partidas.md` define o registro das partidas
- **Base compartilhada:** o cadastro de escolas (RF01, RF02) e a escolha da escola (RF03) também são usados por `SDD/2026-12-24_feat-chave-de-ia-por-escola.md` e podem ser entregues primeiro
- **Publicação:** regras e índices antes do app

### Recursos necessários

- Emulador do Firestore com 2 escolas, 60 professores e 200 publicações
- Lista das escolas e dos professores de cada uma, fornecida pelo PO
- Autorização do PO para publicar regras e índices em produção

## Critérios de Aceitação / Entregas

- [ ] **CA01:** Dado o administrador, quando cria duas escolas e liga um professor a ambas, então o professor passa a ver as duas bibliotecas. Um nome vazio ou repetido é recusado com o motivo.
- [ ] **CA02:** Dado uma escola desativada, quando um professor dela abre a biblioteca, então ela não aparece e ninguém publica nela. Reativada, os jogos voltam como estavam.
- [ ] **CA03:** Dado 60 professores cadastrados, quando o administrador procura o mais antigo, então consegue encontrá-lo e ligá-lo. Ao desfazer a ligação, o professor perde o acesso àquela biblioteca, mas mantém as cópias que fez.
- [ ] **CA04:** Dado um professor sem escola, quando abre a biblioteca, então vê a orientação. Dado uma escola sem jogos, então vê o convite para publicar o primeiro.
- [ ] **CA05:** Dado um professor de duas escolas, quando alterna entre elas, então vê só os jogos da escolhida, e a escolha continua ao voltar.
- [ ] **CA06:** Dado um jogo salvo e completo, quando confirmo a publicação em uma escola, então os colegas dela o veem na hora, com o meu nome. A outra escola não vê.
- [ ] **CA07:** Dado a tela de publicação, quando reviso antes de confirmar, então vejo exatamente o que será publicado. O dado gravado não contém e-mail, turma, resultados nem alunos.
- [ ] **CA08:** Dado um jogo publicado, quando mudo ou apago o original, então a biblioteca não muda. Meu jogo mostra que há alterações não publicadas.
- [ ] **CA09:** Dado alterações não publicadas, quando toco em "Atualizar na biblioteca", então os colegas veem a nova versão, com as mesmas curtidas e usos, e as cópias já feitas não mudam.
- [ ] **CA10:** Dado uma publicação minha, quando confirmo a retirada, então ela some para todos. Dado a de um colega, então não vejo essa opção, e só o administrador consegue retirá-la.
- [ ] **CA11:** Dado um jogo na biblioteca, quando abro a prévia, então vejo todas as perguntas, com as respostas certas marcadas, sem criar nada na minha conta.
- [ ] **CA12:** Dado um jogo de um colega, quando copio, então ele aparece nos meus baralhos com o nome do autor original. Editar a cópia não muda a biblioteca, e a cópia continua se a publicação for retirada.
- [ ] **CA13:** Dado um jogo de um colega, quando toco em "Jogar", então o lobby abre sem criar baralho. A partida fica no meu histórico, e o autor não a vê. Se salvo edições, é criada uma cópia minha.
- [ ] **CA14:** Dado 200 jogos, quando filtro por Ciências, 7º ano e um código BNCC, ou busco parte do título, então acho também os que ainda não estavam na tela. Sem resultado, vejo que toda a biblioteca foi verificada.
- [ ] **CA15:** Dado cada ordenação, quando toco em "Carregar mais" até o fim, então vejo todos os jogos, sem repetição, e a lista não baixa as perguntas.
- [ ] **CA16:** Dado que copio e jogo o mesmo jogo várias vezes, quando vejo os usos, então conto uma vez. O autor não conta, e uma tentativa de gravar o total direto no banco é negada.
- [ ] **CA17:** Dado um jogo de um colega, quando curto, descurto e curto de novo, inclusive em dois aparelhos, então o total sobe só 1. No meu próprio jogo, não há botão de curtir.
- [ ] **CA18:** Dado um problema em um jogo, quando envio o aviso com o motivo, então o administrador o vê, com jogo e escola, e pode retirar ou encerrar. O autor não vê quem avisou.
- [ ] **CA19:** Dado um visitante, um aluno, uma conta desativada ou um professor de outra escola, quando tenta ler, publicar, alterar ou retirar direto no banco, então as regras negam.
- [ ] **CA20:** Dado uma instalação sem escolas, quando uso o app, então importação, baralhos, pastas, favoritos e jogos funcionam como hoje.
- [ ] **CA21:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando busco, vejo, copio, curto e publico, então concluo tudo e ouço os resultados.
- [ ] **CA22:** Dado um jogo com pergunta incompleta, acima do tamanho permitido, ou uma falha de rede, quando publico, então vejo o motivo e nada fica publicado pela metade.
- [ ] **CA23:** Dado um professor desativado, desligado da escola ou excluído, quando um colega abre a biblioteca, então os jogos dele continuam disponíveis. No caso da exclusão, o nome é trocado por "Autor removido".

## O que a atividade não inclui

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
| D08 | Quem escreve o texto sobre direito autoral e dados pessoais exibido ao publicar? A proposta é um texto curto do app, revisado pela escola | PO | Não | | |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Escolas e ligações | integração (emulador) + e2e | CA01, CA02, CA03 | Criar, renomear, desativar e reativar; ligar o 60º professor a duas escolas e desligar de uma | Acesso muda conforme a ligação |
| CT02 | Estados da biblioteca | e2e | CA04, CA05 | Abrir sem escola, com escola vazia e com duas escolas | Orientação certa; escolha lembrada |
| CT03 | Publicar | integração + e2e | CA06, CA07 | Publicar em uma e em duas escolas; inspecionar o dado gravado | Visível só onde publicado; sem dados a mais |
| CT04 | Atualizar e retirar | integração | CA08, CA09, CA10 | Editar, atualizar, apagar o original e retirar; repetir como colega e administrador | Cópias e contadores preservados; permissões certas |
| CT05 | Ver, copiar e jogar | e2e | CA11, CA12, CA13 | Abrir a prévia, copiar, editar, jogar e salvar edições no lobby | Nada criado sem pedido; o jogo do colega nunca muda |
| CT06 | Busca e ordenação | integração (emulador) | CA14, CA15 | Com 200 jogos, combinar filtros, buscar o mais antigo e percorrer cada ordenação | Sem falta nem repetição; sem baixar perguntas |
| CT07 | Contadores | integração (emulador) | CA16, CA17 | Copiar e jogar 5 vezes; curtir de dois aparelhos ao mesmo tempo; forçar o total no banco | Uma contagem por professor; fraude negada |
| CT08 | Avisar um problema | integração + e2e | CA18 | Enviar aviso, repetir, retirar e encerrar | Administrador informado; autor não vê quem avisou |
| CT09 | Regras de acesso | integração (emulador) | CA19 | Testar cada operação como visitante, aluno, conta desativada, professor de outra escola e colega | Só o permitido passa |
| CT10 | Regressão | e2e | CA20 | Sem escolas, usar importação, baralhos, pastas e jogo | Igual a hoje |
| CT11 | Falhas ao publicar | integração | CA22 | Publicar incompleto, acima do tamanho e sem rede no meio | Motivo exibido; nada pela metade |
| CT12 | Saída do professor | integração | CA23 | Desativar, desligar e excluir um autor com jogos publicados | Jogos mantidos; nome removido na exclusão |
| CT13 | Acessibilidade e idiomas | manual | CA21 | Percorrer tudo com teclado e leitor de tela, nos dois idiomas | Ações concluídas e anunciadas |

## URL Complementar

- Documentação técnica: `firestore.rules`, `apps/lousa-viva/src/lib/teacher-firestore.ts`, `apps/lousa-viva/src/lib/admin-firestore.ts`, `docs/deploy-producao.md`
- Protótipo / mockup: a produzir na revisão, por ser uma tela nova; anexar aqui a opção aprovada
- Discussões relacionadas: `SDD/DONE/2026-12-22_baralhos-favoritos-e-pastas.md`, `SDD/DONE/2026-12-22_convite-conclusao-cadastro-por-email.md`
- Referências de design: cartões de baralho em `apps/lousa-viva/src/components/SavedDecksOrganizer.tsx`
- Requisitos originais: levantamento de features e respostas do PO em 2026-12-24
- Issue / PR relacionado: a preencher após abrir o PR
