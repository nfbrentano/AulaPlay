# [FEAT] Chave de IA por escola e controle de consumo

> **Status:** Concluída
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-27
> **Nota de conclusão:** Implementada e validada em 2026-12-27: `packages/quiz-extractor` (`tsc` + 10 arquivos / 60 testes), `apps/lousa-viva` (`tsc --noEmit`, `eslint`, 60 arquivos / 507 testes unitários incluindo `school-ai-keys-and-usage.test.ts`, e `build:static`) e validação estática de `firestore.rules` (`firebase_validate_security_rules`: OK) passaram com 0 erros. Pendentes de validação em ambiente com emulador/produção: `school-ai-keys.emulator.test.ts` (2 testes ignorados sem `RULES_EMULATOR_PORT`, `CA13` / `CT08`), comparação real com o painel do Google (`CT10`), percurso completo com leitor de tela no navegador (`CA16` / `CT11`) e publicação de `firestore.rules` e `firestore.indexes.json` em produção.

## Detalhes da Atividade

- **O que precisa ser feito:** Dar a cada escola a própria chave de IA, medir o uso por escola e por professor e avisar o administrador quando o consumo do mês se aproxima do limite.
- **Problema e evidência:**
  - **Conta única:** uma chave vale para "todos os professores" ou para um professor (`aiKeys.scope` em `firestore.rules`). Não há como separar o gasto por escola.
  - **Consumo invisível:** o Google informa os tokens gastos em cada resposta, mas `client-ingest.ts` descarta esse dado. Só a fatura mostra o total.
  - **Duas chaves não separam a conta:** no Google, a cobrança e os limites são do projeto, não da chave. Duas chaves do mesmo projeto somam no mesmo gasto.
  - **Chave exposta:** o app no ar envia a chave ao navegador do professor, que chama o Google direto. Quem souber procurar consegue copiá-la.
  - **Escolha imprevisível:** com várias chaves gerais ativas, `getActiveAiKeyForTeacher` usa a primeira que o banco devolver.
- **Impacto de não fazer:** Uma escola gasta por conta de outra, não há como repassar o custo, e um uso fora do normal só aparece na fatura.
- **Para quem é destinado:** Administrador geral, que cuida das chaves e da cobrança, e professores que usam IA.
- **História de usuário:** Como administrador, quero uma chave por escola e o consumo de cada uma, para cobrar o custo certo e agir antes de passar do limite.
- **Como saberemos que deu certo:** Em um mês de uso, a soma de tokens do app difere em até 10% do painel do Google de cada escola, e nenhuma chamada de uma escola aparece no projeto de outra.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Nova opção "Escola" em "Quem pode usar", na tela de chaves. Cada escola tem no máximo uma chave ativa | P0 | CA01, CA02 |
| RF02 | Ao cadastrar, a tela explica que cada escola precisa de um projeto próprio no Google, com limite mensal de gasto, e pede a confirmação do administrador | P0 | CA01 |
| RF03 | A mesma chave não pode ser usada em duas escolas | P0 | CA02 |
| RF04 | Trocar a chave de uma escola sem interromper o uso e sem perder o histórico de consumo | P0 | CA03 |
| RF05 | O professor vê e troca a "escola em uso". É a mesma escolha da biblioteca e define qual escola paga | P0 | CA04, CA05 |
| RF06 | Ordem da chave: a do próprio professor, se houver; senão, a da escola em uso. A chave geral atende só professores sem escola | P0 | CA05, CA06 |
| RF07 | Escola sem chave, ou com a chave recusada por limite ou cobrança, fica sem IA. O professor vê o motivo e pode seguir sem IA. O app nunca usa a chave de outra escola nem a geral | P0 | CA06, CA07 |
| RF08 | Registrar o uso de toda chamada: importar texto, arquivo e imagens, regenerar, reforço, traduzir, encurtar resposta do Anagrama e busca de trechos em arquivos grandes, inclusive tentativas extras | P0 | CA08, CA09 |
| RF09 | O registro guarda mês, escola, professor, chave, modelo, tipo de uso, quantidade de usos e tokens de entrada e de saída | P0 | CA08 |
| RF10 | Painel do administrador por mês: total por escola e, dentro dela, por professor e por tipo de uso. Uso com chave de professor ou geral aparece separado | P0 | CA10 |
| RF11 | Limite mensal opcional por escola, em quantidade de usos, com aviso ao administrador em 80% e em 100%. O limite do app avisa, mas não bloqueia | P1 | CA11 |
| RF12 | Exportar o mês em CSV, por escola e professor | P1 | CA12 |
| RF13 | O painel informa que os números são estimados e que a fatura do Google é o valor oficial | P0 | CA10 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Só professores ativos da escola leem a chave dela. A regra vale no banco. Alunos e visitantes nunca leem chave nem consumo | P0 | CA13 |
| RNF02 | O professor só soma ao próprio uso, em escola de que faz parte. Não apaga, não diminui e não vê o uso dos colegas | P0 | CA13 |
| RNF03 | O registro não guarda o texto enviado, a resposta, o título da aula nem a chave | P0 | CA08 |
| RNF04 | Falha ao registrar o uso não impede a geração. O registro é tentado de novo, sem contar duas vezes | P0 | CA09 |
| RNF05 | Instalação sem escolas e chaves já cadastradas funcionam como hoje | P0 | CA14 |
| RNF06 | A chave nunca aparece em mensagens de erro, relatórios ou CSV | P0 | CA12, CA15 |
| RNF07 | Utilizável por teclado, com alvos de 44 px, em pt-BR e em en-US | P0 | CA16 |

### Dependências técnicas

- **Cadastro de escolas:** RF01, RF02 e RF03 de `SDD/2026-12-24_feat-biblioteca-da-escola.md` (escolas, ligação de professores e escola escolhida). Essa parte precisa vir antes; a biblioteca em si, não
- **Projeto por escola no Google:** criado pelo administrador fora do app. O limite mensal é configurado por projeto no Google AI Studio. O app não consegue conferir se duas chaves são do mesmo projeto
- `firestore.rules`: novo tipo de chave, ligação com a escola e coleção de consumo. Hoje a regra aceita só `all_teachers` e `teacher`
- `firestore.indexes.json`: consumo por mês e escola
- `apps/lousa-viva/src/lib/admin-firestore.ts`: `createAiKey`, `getActiveAiKeyForTeacher` e a troca de chave
- `apps/lousa-viva/src/components/`: `AdminClient.tsx`, e os pontos que buscam a chave em `LauncherClient.tsx`, `LobbyClient.tsx`, `ResultsClient.tsx` e `LaunchClient.tsx`
- `apps/lousa-viva/src/lib/client-ingest.ts` e `packages/quiz-extractor/src/vector-fact-store.ts`: pontos que chamam o Google e precisam devolver os tokens. O segundo é usado na busca de trechos
- **Limite ou sobrecarga:** o Google usa o erro 429 nos dois casos, e hoje o app sempre troca de modelo e tenta de novo. É preciso separar limite do projeto de sobrecarga passageira
- **Ocultar a chave nos erros:** `redactAiSecrets` (`lib/ai-providers.ts`) só reconhece o formato `AIza...`; a tela de chaves também aceita `AQ...`. Os erros do Gemini em `client-ingest.ts` não passam por essa função
- **NVIDIA NIM:** a resposta de `lib/ai-proxy.ts` traz só o texto. Sem mudança ali, o uso é contado sem tokens. Esse provedor não funciona na versão no ar, a menos que haja um servidor intermediário configurado

### Recursos necessários

- Um projeto no Google com cobrança e limite mensal para cada escola, criado pelo PO
- Autorização do PO para publicar regras e índices em produção
- Duas chaves de teste, de projetos diferentes, para comparar o app com o painel do Google

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado o administrador, quando cadastra uma chave para a escola A, então vê a orientação sobre projeto e limite, confirma, e os professores da escola A passam a usar essa chave.
- [x] **CA02:** Dado a escola A com chave ativa, quando tento ativar uma segunda para ela, ou a mesma chave na escola B, então sou impedido, com o motivo.
- [x] **CA03:** Dado a troca da chave da escola A, quando um professor usa IA em seguida, então a nova é usada sem ele fazer nada, e o consumo do mês continua somando.
- [x] **CA04:** Dado um professor de duas escolas, quando abre uma tela com IA, então vê a escola em uso e consegue trocá-la antes de gerar.
- [x] **CA05:** Dado esse professor com a escola B em uso, quando gera perguntas, então a chave e o consumo são da B. Se troca de escola durante a geração, ela termina na conta da B.
- [x] **CA06:** Dado uma escola sem chave e uma chave geral ativa, quando um professor dela tenta usar IA, então vê que a escola não tem chave, e a geral não é usada. Dado um professor sem escola, então a chave geral funciona como hoje.
- [x] **CA07:** Dado que o Google recusa a chave por limite ou cobrança, quando o professor gera, então o app não insiste com outros modelos e explica que a escola atingiu o limite. O material já importado não se perde.
- [x] **CA08:** Dado cada tipo de uso de IA, quando ele termina, então o consumo do mês soma um uso e os tokens informados pelo Google, e o registro não contém texto da aula nem a chave.
- [x] **CA09:** Dado uma geração que precisou de 3 tentativas, então conta um uso, com os tokens de todas as respostas recebidas. Dado que a rede cai ao registrar, então a geração continua, e o registro entra uma única vez quando a rede volta.
- [x] **CA10:** Dado um mês com uso em duas escolas, quando o administrador abre o painel, então vê o total de cada uma, o detalhe por professor e tipo de uso, o uso fora das escolas e o aviso de que os números são estimados.
- [x] **CA11:** Dado o limite de 100 usos, quando a escola chega a 80 e a 100, então o administrador vê o aviso ao entrar, e os professores continuam gerando. Sem limite definido, não há aviso.
- [x] **CA12:** Dado um mês, quando exporto o CSV, então os totais são iguais aos do painel, sem a chave, e nomes iniciados por "=" não viram fórmula.
- [ ] **CA13:** Dado um visitante, um aluno, uma conta desativada ou um professor de outra escola, quando tenta ler a chave ou o consumo da escola A direto no banco, então as regras negam. Um professor da escola A também não consegue diminuir o uso nem somar em nome de outro. *(Regras validadas sintaticamente; falta executar `school-ai-keys.emulator.test.ts` no emulador.)*
- [x] **CA14:** Dado uma instalação sem escolas, quando uso as chaves atuais, então tudo funciona como antes, e o consumo aparece em "Fora das escolas".
- [x] **CA15:** Dado qualquer erro de IA, quando a mensagem aparece, então ela não contém a chave.
- [ ] **CA16:** Dado só o teclado ou um leitor de tela, em pt-BR e em en-US, quando troco a escola em uso, cadastro uma chave e leio o painel, então concluo tudo. *(Paridade i18n, alvos de 44px e `Dialog`/`Field` validados; falta percurso manual com leitor de tela no navegador.)*

## O que a atividade não inclui

- Passar as chamadas por um servidor: motivo: decisão do PO, fica para a segunda fase
- Bloqueio pelo limite do app: motivo: feito no navegador, seria fácil de contornar. A trava real é o limite do projeto no Google
- Valor em reais: motivo: o preço muda por modelo e com o câmbio; a fatura do Google é a fonte oficial
- Cobrança da escola, boleto ou nota fiscal: motivo: o app fornece os números; a cobrança é feita fora
- Criar projetos e chaves no Google pelo app: motivo: exige acesso à conta de cobrança
- Recuperar o consumo de meses anteriores: motivo: não foi registrado
- Aviso por e-mail ao atingir o limite: motivo: exige servidor

**Segunda fase, com servidor (registrada, não incluída):**

- A chave deixa de ir ao navegador, a medição passa a ser confiável, e o app pode bloquear no limite
- Exige Cloud Functions, com o plano pago Blaze do Firebase, e um SDD próprio
- O registro de consumo desta fase deve servir para a segunda sem migração

### Considerado para o futuro (P2)

- Limite por professor
- Gráfico do consumo ao longo do ano

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O que o controle precisa fazer? | PO | Sim | Separar por escola, medir e avisar | 2026-12-24 |
| D02 | Onde as chamadas de IA são feitas? | PO | Sim | No navegador agora; servidor em uma segunda fase | 2026-12-24 |
| D03 | E se a escola não tem chave ou atingiu o limite? | PO | Sim | Fica sem IA, com aviso | 2026-12-24 |
| D04 | Qual escola paga quando o professor tem mais de uma? | PO | Sim | A escola em uso | 2026-12-24 |
| D05 | A chave de um professor específico continua valendo antes da chave da escola? A proposta é sim, como hoje, com o uso fora da conta da escola | PO | Não | Sim, mantida a precedência da chave pessoal com consumo contabilizado fora das escolas. | 2026-12-27 |
| D06 | O limite do app é em usos ou em tokens? A proposta é em usos, mais fácil de entender, com os tokens visíveis no painel | PO | Não | Limite mensal em quantidade de usos, mantendo os tokens de entrada e saída visíveis no painel. | 2026-12-27 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Cadastro da chave | integração (emulador) + e2e | CA01, CA02, CA03 | Cadastrar, repetir na mesma escola e em outra, trocar durante o uso | Uma chave ativa por escola; troca sem interrupção |
| CT02 | Qual chave é usada | unit | CA05, CA06, CA14 | Combinar professor com e sem escola, com chave própria, com chave geral e com escola sem chave | Ordem do RF06; nunca a chave de outra escola |
| CT03 | Escola em uso | e2e | CA04, CA05 | Alternar a escola antes e durante uma geração, e em duas abas | A escola do início da geração paga |
| CT04 | Limite no Google | unit (respostas simuladas) | CA07 | Simular limite do projeto, cobrança suspensa e sobrecarga passageira | Só a sobrecarga troca de modelo |
| CT05 | Registro por tipo de uso | integração | CA08, CA09 | Simular cada tipo, 3 tentativas, resposta sem tokens, cancelamento e queda de rede | Um registro por uso; tokens somados; nada de conteúdo |
| CT06 | Painel e limite | unit + e2e | CA10, CA11 | Criar uso em duas escolas e fora delas; passar por 79, 80, 99 e 100; virar o mês | Totais certos; avisos no ponto certo |
| CT07 | CSV | unit | CA12 | Exportar mês cheio, vazio e com nomes especiais | Igual ao painel; sem chave e sem fórmula |
| CT08 | Regras de acesso | integração (emulador) | CA13 | Ler e gravar chave e consumo com cada perfil; tentar diminuir e somar em nome de outro | Só o permitido passa |
| CT09 | Sigilo da chave | unit | CA15 | Provocar erros que devolvem a chave no texto, nos formatos `AIza...` e `AQ...` | Chave oculta nos dois formatos |
| CT10 | Comparação com o Google | manual | CA08, CA10 | Usar duas chaves de projetos diferentes por um dia e comparar os painéis | Diferença de até 10%; nada no projeto errado |
| CT11 | Acessibilidade e idiomas | manual | CA16 | Percorrer com teclado e leitor de tela, nos dois idiomas | Ações concluídas |

## URL Complementar

- Documentação técnica: [cobrança](https://ai.google.dev/gemini-api/docs/billing) e [limites](https://ai.google.dev/gemini-api/docs/rate-limits) da API do Gemini, consultados em 2026-12-24; `apps/lousa-viva/src/lib/admin-firestore.ts`, `firestore.rules`
- Protótipo / mockup: N/A: usa a tela de chaves que já existe; o painel segue as tabelas da administração
- Discussões relacionadas: `SDD/2026-12-24_feat-biblioteca-da-escola.md`, `SDD/DONE/2026-12-17_roteador-ia-proxy-nvidia-nim-e-gemini.md`, `SDD/DONE/2026-12-22_fix-ai-proxy-rate-limit-uid.md`
- Referências de design: N/A: segue os padrões atuais da administração
- Requisitos originais: pedido do PO em 2026-12-24, de uma chave por escola para controlar a bilhetagem
- Issue / PR relacionado: a preencher após abrir o PR
