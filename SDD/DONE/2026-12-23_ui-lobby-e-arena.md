# (UI) Lobby e arena: menos botões no topo e ação principal sempre à mão

> **Status:** Concluída · **Criada em:** 2026-12-23 · **Atualizada em:** 2026-12-23
> **Nota de conclusão:** conferida no navegador local, sem Firebase (1366 e 375px), e por testes. **Site ainda não publicado.** Não testado em aparelho real nem em projetor.

---

## **Detalhes da Atividade**

Revisão do lobby e da arena no navegador local (1366, 1024 e 375px):

- O cabeçalho do lobby tem 8 botões misturados (voltar, idioma, tema, exportar, revisar, traduzir, iniciar). No celular ocupa a primeira tela inteira.
- No desktop, ao escolher uma dinâmica mais abaixo, o botão "Iniciar Jogo" sai da tela.
- No celular, a lista de dinâmicas em uma coluna deixa a página com mais de 4.000px.
- O cabeçalho da arena tem até 8 controles. Em 1366px o título da aula vira "Siste...".

---

## **Requisitos da Atividade**

1. **Lobby, cabeçalho:** idioma, tema, exportar PPTX e exportar PDF vão para um menu "Opções". Voltar, revisar e traduzir continuam visíveis.
2. **Lobby, ação principal:** a barra inferior fixa passa a aparecer em todos os tamanhos e é o único lugar de iniciar, continuar ou começar nova partida. No desktop ela mostra a dinâmica e a quantidade de equipes escolhidas.
3. **Lobby, dinâmicas:** no celular, cartões compactos em duas colunas, com a descrição só da dinâmica escolhida. Em telas largas, três colunas.
4. **Arena, cabeçalho:** ficam visíveis contador, título, BNCC, tempo, +15s, pausar, tela cheia e "Ajustes". Idioma, tema, som, voltar ao lobby e encerrar vão para o painel "Ajustes", que fecha com Esc e com clique fora.
5. Os atalhos de teclado da arena continuam iguais.
6. Textos novos em pt-BR e en-US.

---

## **Critérios de Aceitação / Entregas**

- [x] **CA01** – Dado que abro o lobby, quando olho o cabeçalho, então vejo voltar, opções, revisar e traduzir, sem exportar, idioma ou tema soltos.
- [x] **CA02** – Dado que estou no lobby em qualquer tamanho, quando rolo até a última dinâmica e a escolho, então "Iniciar Jogo" continua visível.
- [x] **CA03** – Dado que há uma partida em andamento, quando abro o lobby, então "Continuar" e "Nova partida" aparecem na barra inferior, uma única vez.
- [x] **CA04** – Dado uma tela de 375px, quando abro o lobby, então as dinâmicas aparecem em duas colunas e não há rolagem horizontal.
- [x] **CA05** – Dado um jogo em 1366x768, quando olho o cabeçalho da arena, então o título "Sistema Solar e Movimentos da Terra" aparece inteiro.
- [x] **CA06** – Dado que o painel "Ajustes" está aberto, quando pressiono Esc ou clico fora, então ele fecha e o jogo não muda de estado.
- [x] **CA07** – Dado o projeto, quando rodo typecheck, lint, testes e build:static, então não há erros.

---

## **O que a atividade não inclui**

- Telas do aluno no celular, resultados e relatórios.
- Outras dinâmicas da arena além do cabeçalho compartilhado.
- Manter a tela acesa e instalação como app.
- Publicar o site.

---

## **Sugestões de casos de teste**

- **CT01** – Abrir o menu "Opções" do lobby e conferir idioma, tema e as duas exportações. (CA01)
- **CT02** – Em 1366x768 e 375x812, escolher a última dinâmica e conferir o botão de iniciar. (CA02)
- **CT03** – Iniciar, voltar ao lobby e conferir a barra inferior. (CA03)
- **CT04** – Medir colunas e rolagem horizontal em 375px. (CA04)
- **CT05** – Conferir o título na arena em 1366x768. (CA05)
- **CT06** – Abrir "Ajustes" e fechar com Esc e clique fora. (CA06)
- **CT07** – Rodar os comandos de verificação. (CA07)

---

## **URL Complementar**

- Local: http://localhost:3000/launch?lessonId=lsn_8742&token=mock_jwt_token_dev
