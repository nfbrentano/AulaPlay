# [FEAT] Seletor de ano de ensino e perguntas no nível do ano

> **Status:** Concluída (sem a avaliação de professor, dispensada)
> **Autor:** Natanael Brentano · **Revisor:** · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-24
> **Nota:** conferida por testes, no navegador (versão estática e rotas de servidor, sem Firebase) e, em 2026-12-24, com IA real (`gemini-3.5-flash-lite`) no 1º ano, 6º ano e 3ª série: quantidade de alternativas, tamanho dos enunciados e tempo seguiram o ano. Para o professor observar: na 3ª série vieram assuntos além do material (aerossóis, ligações de hidrogênio) e a alternativa certa costuma ser a mais longa. **Dispensada pelo autor em 2026-12-24:** a avaliação de um professor (CT09, a validação da tabela em D02 e a meta de 80% sem reescrita), que portanto não foram verificados. D05 segue a proposta, já em vigor. A rota local corta a IA em 8s e falhou em 2 de 5 chamadas. Publicada em 2026-12-24 pelo PR 13.

## Detalhes da Atividade

- **O que precisa ser feito:** Deixar o professor escolher o ano ao importar uma aula e usar esse ano para calibrar as perguntas geradas por IA.
- **Problema e evidência:** A tela de importação pede título, arquivo e quantidade de perguntas, mas não o ano. Os pedidos à IA em `lib/client-ingest.ts` não citam o ano: ele é guardado em `metadata.grade` só quando o material já o traz (JSON ou E-Stacy).
- **Impacto de não fazer:** A mesma aula gera o mesmo tipo de pergunta para o 2º ano e para o Ensino Médio, e o professor precisa reescrever o que ficou fácil ou difícil demais.
- **Para quem é destinado:** Professor do Ensino Fundamental e Médio.
- **História de usuário:** Como professor, quero informar o ano da turma, para as perguntas saírem com linguagem e dificuldade adequadas sem eu reescrever.
- **Como saberemos que deu certo:** Em uma amostra de 3 aulas em 3 anos diferentes, pelo menos 80% das perguntas usadas sem reescrita, na avaliação de um professor. _(não medido: avaliação dispensada em 2026-12-24)_

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Seletor "Ano de ensino" na importação: 1º a 9º EF, 1ª a 3ª EM e "Não informar" | P0 | CA01 |
| RF02 | O último ano escolhido vem pré-selecionado | P1 | CA02 |
| RF03 | O ano escolhido é gravado em `metadata.grade` e prevalece sobre o que vier no arquivo | P0 | CA03 |
| RF04 | Toda geração de perguntas por IA (texto, documentos, imagens, perguntas abertas, reforço e variação) inclui as regras do ano escolhido | P0 | CA04, CA05 |
| RF05 | Só a linha do ano escolhido vai no pedido, não o guia inteiro | P0 | CA04 |
| RF06 | O tempo por pergunta segue o ano (15, 20, 30, 45 ou 60s), editável na revisão | P1 | CA06 |
| RF07 | Sem IA (extração local), avisar que as perguntas não foram adaptadas ao ano | P0 | CA07 |
| RF08 | O pedido à IA trata só conteúdo da aula e ano, sem dados de alunos | P0 | CA04 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Sem escolha de ano, o resultado é o de hoje | P0 | CA08 |
| RNF02 | A tabela por ano tem uma fonte no código, e um teste acusa diferença para o guia em `docs/skills/` | P1 | CA09 |
| RNF03 | Seletor utilizável no teclado e com 44px de altura; textos em pt-BR e en-US | P0 | CA01 |

### Dependências técnicas

- Guia em `docs/skills/perguntas-por-ano-de-ensino.md` (rascunho já escrito; o exemplo dele foi validado com `GameDeckSchema`)
- `LauncherClient.tsx`, `lib/client-ingest.ts`, `lib/deck-portability.ts`
- Rotas de servidor: `lib/ingest-service.ts`, `lib/document-ingest.ts`, `lib/document-parser.ts`, `lib/vision-ingest.ts` e o pacote `packages/quiz-extractor`
- `[FEAT] Reforço de uma pergunta só ganha novas perguntas por IA` deve usar o mesmo ano do baralho original

### Recursos necessários

- Um professor de cada etapa para validar a tabela do guia
- Chave de IA para o teste manual

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado a tela de importação, quando abro o seletor, então vejo os 12 anos e "Não informar".
- [x] **CA02:** Dado que escolhi o 7º ano na última importação, quando volto à tela, então o 7º ano está selecionado.
- [x] **CA03:** Dado um arquivo que diz "9º ano" e a escolha "6º ano", quando importo, então o baralho fica como 6º ano.
- [x] **CA04:** Dado que escolhi o 2º ano, quando a IA é chamada, então o pedido contém as regras do 2º ano e não as dos outros. _(conferido com a IA simulada)_
- [x] **CA05:** Dado um reforço ou uma variação de um baralho do 8º ano, quando a IA é chamada, então o pedido leva as regras do 8º ano.
- [x] **CA06:** Dado o 1º ano, quando o baralho é criado, então o tempo é 60s e cada pergunta tem 3 alternativas. _(vale para perguntas geradas por IA; as que vêm prontas do material mantêm as alternativas e recebem o aviso)_
- [x] **CA07:** Dado que não há chave de IA, quando importo com um ano escolhido, então vejo o aviso de que não houve adaptação.
- [x] **CA08:** Dado "Não informar", quando importo, então o pedido à IA e o resultado são os de hoje. _(a escolha "Não informar" não apaga o ano que já vem no arquivo, e variação e reforço passam a segui-lo)_
- [x] **CA09:** Dado que altero um número na tabela do guia e não no código, quando rodo os testes, então um deles falha.

## O que a atividade não inclui

- Educação Infantil, EJA e Ensino Superior: motivo: exigem critérios próprios, a definir
- Validar se o conteúdo pertence ao currículo do ano: motivo: exige a base completa da BNCC
- Sugerir o ano automaticamente a partir do arquivo: motivo: prematuro

### Considerado para o futuro (P2)

- Guardar o ano por turma
- Mostrar no Dashboard o desempenho por ano
- Professor ajustar a tabela para a própria escola
- Oferecer as habilidades da BNCC do ano e da disciplina para o professor marcar, e enviar o texto delas à IA

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-----------------------------|-------------|----------|---------------|
| D01 | O seletor é obrigatório? A proposta é opcional | PO | Sim | Opcional (proposta adotada) | 2026-12-24 |
| D02 | Os valores da tabela (palavras, mistura, tempo) estão certos para as turmas reais? | PO | Sim | Valores da proposta adotados; validação com professores dispensada pelo autor | 2026-12-24 |
| D03 | Precisa de Educação Infantil ou EJA agora? | PO | Não | Não por enquanto (proposta adotada) | 2026-12-24 |
| D04 | A BNCC não separa habilidades por série no Ensino Médio (`EM13` vale para qualquer série). Manter três opções (1ª a 3ª) ou uma só? A proposta é manter três, como ajuste de linguagem e tempo | PO | Não | Três opções (proposta adotada) | 2026-12-24 |
| D05 | Importações automáticas (extensão, favorito e E-Stacy) não passam pela tela do seletor. Devem usar o último ano escolhido? A proposta é não aplicar sem o professor ver | PO | Não | Segue a proposta: o ano não é aplicado nessas importações | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Lista do seletor | unit | CA01 | Renderizar a tela | 13 opções |
| CT02 | Lembrar escolha | unit | CA02 | Escolher, recarregar | Mesmo ano |
| CT03 | Escolha prevalece | unit | CA03 | Importar JSON de 9º com escolha 6º | 6º |
| CT04 | Pedido à IA | unit | CA04, CA05 | Capturar o texto enviado em cada fluxo | Só as regras do ano |
| CT05 | Tempo e alternativas | integração | CA06 | Simular resposta para o 1º ano | 60s, 3 alternativas |
| CT06 | Sem chave | manual | CA07 | Importar sem chave | Aviso visível |
| CT07 | Não informar | unit | CA08 | Comparar o pedido com o atual | Igual |
| CT08 | Fonte única | unit | CA09 | Comparar tabela do guia com a do código | Iguais |
| CT09 | Qualidade | manual | CA04 | 3 aulas em 3 anos, avaliadas por professor | 80% sem reescrita. **Dispensado em 2026-12-24, não executado** |
| CT10 | Rotas de servidor | integração | CA03, CA04, CA06, CA07 | Importar texto, imagens e material pronto com um ano escolhido | Regras do ano no pedido; tempo e alternativas do ano; aviso quando não há IA |

## URL Complementar

- **Documentação técnica:** `docs/skills/perguntas-por-ano-de-ensino.md`, `apps/lousa-viva/src/lib/client-ingest.ts`
- **Protótipo / mockup:** N/A
- **Discussões relacionadas:** Revisão de UI/UX no navegador local em 2026-12-23
- **Referências de design:** N/A
- **Requisitos originais:** Pedido de um seletor de ano e de um guia em MD para direcionar as perguntas
- **BNCC:** documento oficial do MEC, versão final (600 páginas): códigos nas págs. 32 e 36 do PDF, progressão na pág. 33, alfabetização no 1º e 2º anos nas págs. 61 e 91
- **Issue / PR relacionado:** https://github.com/nfbrentano/AulaPlay/pull/13
