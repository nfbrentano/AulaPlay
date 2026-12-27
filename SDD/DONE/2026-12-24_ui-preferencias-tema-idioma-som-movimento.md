# [UI] Preferências de exibição: tema automático, idioma, som e movimento

> **Status:** Concluída
> **Autor:** Natanael Fernando Gatti Brentano · **Revisor:** a definir · **Criada em:** 2026-12-24 · **Atualizada em:** 2026-12-26
> **Nota de conclusão:** Revalidada em 2026-12-26: `display-preferences.test.ts` e o novo teste `student-locale-precedence.test.ts` (`CT04` / `CA04`), além de `typecheck`, `lint`, 501 testes unitários e `build:static`, passaram com 0 erros. Itens diferidos para `SDD/2026-12-25_chore-validacao-manual-das-features.md`: movimento reduzido nas dinâmicas no navegador (`CA05` / `CT06`), cores da barra do navegador e controles nativos em celular físico / PWA instalado (`CA06` / `CT07`).
> **Teste no emulador (2026-12-25):** Build estático do código da `main` (sem o PR 26), Firebase emulado, navegador do computador; celular emulado em 375x812. CA03 e CA04 passaram. CA05: passou nas regras de estilo (animações e transições ficam em 0,01ms); falta jogar roleta, memória e cabo de guerra. CA06: passou na emulação; falta celular real e app instalado.

## Detalhes da Atividade

- **O que precisa ser feito:** reunir tema (automático, claro, escuro), idioma, som e redução de movimento em um painel de preferências acessível em todas as telas, inclusive as do aluno, salvo no próprio aparelho.
- **Problema e evidência:** o tema tem só 2 estados e, depois da primeira escolha, não há como voltar a seguir o sistema; `app/layout.tsx` declara `colorScheme: "light"` e `themeColor` fixo `#4f46e5`, e o manifesto usa fundo claro, mesmo no tema escuro; `/j` não oferece tema nem idioma; o som é controlado só dentro do jogo; não há opção de movimento no app.
- **Impacto de não fazer:** aluno sem como ajustar a tela; flash e barra do navegador em cor errada; preferências espalhadas.
- **Para quem é destinado:** professor e aluno anônimo.
- **História de usuário:** Como usuário, quero ajustar aparência, idioma, som e animações em um só lugar, sem criar conta, para usar o app confortavelmente.
- **Como saberemos que deu certo:** Preferências alcançáveis em até 2 toques em qualquer tela fora de uma pergunta ativa; 0 envio dessas preferências a servidor.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RF01 | Tema com 3 estados (automático, claro, escuro); automático acompanha mudanças do sistema em tempo real | P0 | CA01, CA02 |
| RF02 | Painel de preferências único, aberto pelo menu do cabeçalho e, nas telas do aluno, por um botão discreto | P0 | CA03 |
| RF03 | Idioma no painel; a escolha explícita do aluno vale sobre o idioma da aula | P1 | CA04 |
| RF04 | Som e movimento (automático ou reduzido) no painel, aplicados aos jogos | P1 | CA05 |
| RF05 | `theme-color` e `color-scheme` acompanham o tema efetivo | P0 | CA06 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|---|---|---|---|
| RNF01 | Persistência só em armazenamento local; sem cookie ou requisição nova; funciona com armazenamento bloqueado (usa os padrões) | P0 | CA07 |
| RNF02 | Sem erro de hidratação (React #418) e sem flash de tema errado; `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm --filter @lousa-viva/web build:static` com 0 erros | P0 | CA08 |

### Dependências técnicas

- SDD `2026-12-24_ui-componentes-formulario-e-dialogo.md` (`Dialog`)
- `ThemeProvider.tsx`, `lib/theme-storage.ts`, `LocaleProvider.tsx` em `apps/lousa-viva/src`

### Recursos necessários

- Textos pt-BR e en-US do painel

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado que o tema é automático, quando o sistema muda de claro para escuro, então o app muda sem recarregar.
- [x] **CA02:** Dado que o usuário já tinha claro ou escuro salvo, quando a versão nova carrega, então a escolha é mantida.
- [x] **CA03:** Dado que o aluno está em `/j` ou aguardando o início, quando abre as preferências, então consegue mudar tema, idioma, som e movimento.
- [x] **CA04:** Dado que a aula é em en-US e o aluno escolheu pt-BR, quando o jogo começa, então os textos do sistema ficam em pt-BR e o conteúdo do baralho não é traduzido.
- [ ] **CA05:** Dado que o movimento é reduzido, quando um jogo anima cartas, roleta, corda ou carregamento, então a informação aparece sem movimento amplo (hoje `animate-spin` e `animate-pulse` não são cobertos).
- [ ] **CA06:** Dado que o tema efetivo é escuro, quando a página carrega no celular ou instalada, então a barra do navegador e os controles nativos usam cores escuras.
- [x] **CA07:** Dado que o armazenamento local está bloqueado, quando o usuário muda uma preferência, então ela vale na sessão e nenhum erro aparece.
- [x] **CA08:** Dado que o tema salvo difere do padrão, quando a página carrega, então não há flash nem erro de hidratação no console.

## O que a atividade não inclui

- Sincronizar preferências na conta: motivo: prematuro e exigiria servidor
- Temas extras (ex.: preto puro, como o `black` do SearXNG): motivo: baixo impacto agora
- Novos idiomas: motivo: outra iniciativa

### Considerado para o futuro (P2)

- Tema de alto contraste
- Link ou bloqueio de preferências definido pelo professor para a sala

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|---|---|---|---|---|
| D01 | Durante uma pergunta ativa o aluno pode abrir as preferências? | PO | Não (ocultar para não distrair) | Não: o botão some durante a pergunta e o painel aberto fecha quando ela começa (padrão sugerido, confirmar com o PO) | 2026-12-24 |
| D02 | A SDD de idioma de 2026-12-22 faz o aluno herdar o idioma da aula. O aluno pode sobrepor essa escolha (RF03)? | PO | Sim, para o RF03 | Sim: a escolha explícita vale sobre o idioma da aula; o baralho não é traduzido | 2026-12-24 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---|---|---|---|---|
| CT01 | Seguir o sistema | manual | CA01 | Automático; trocar tema do SO | Muda na hora |
| CT02 | Migração de escolha salva | unit | CA02 | `localStorage` com `dark` | Continua escuro |
| CT03 | Painel no aluno | manual | CA03 | Abrir `/j` no celular | Quatro opções disponíveis |
| CT04 | Precedência de idioma | unit | CA04 | Aula en-US, aluno pt-BR | UI em pt-BR, baralho original |
| CT05 | Movimento reduzido | manual | CA05 | Ativar e rodar cada dinâmica | Sem movimento amplo |
| CT06 | Cores do navegador | manual | CA06 | Celular no escuro | Barra e controles escuros |
| CT07 | Armazenamento bloqueado | unit | CA07 | `setItem` lança erro | Sem exceção |
| CT08 | Hidratação | integração | CA08 | Recarregar com cada tema | Console sem #418 |

## Notas de implementação (2026-12-24)

- O painel usa o componente `Dialog` e os tokens de cor do guia de interface.
- A arena passou a seguir o tema do app; a chave `lousa:arena-theme` e o botão de tema da arena saíram.
- O manifesto continua com cores fixas (não há variação por tema), então a tela de abertura do app instalado segue clara. A barra do navegador usa o `theme-color` atualizado pelo script.
- A tela do aluno não toca som hoje; a opção de som vale para os jogos abertos neste aparelho.
- Depois de escolher um idioma, o aluno não tem como voltar a "seguir a aula".

### Validação

- `typecheck`, `lint`, `test` e `build:static`: sem erros.
- No navegador local: `/j` em 375px (CT03, sem sala), tema automático e claro (CT01), painel na arena com teclas de atalho ignoradas, sem erro no console ao recarregar (CT08).
- Pendente: painel na espera de uma sala real (CA03), movimento reduzido em cada dinâmica (CT05/CT06) e cores em celular físico (CT06/CT07). Precedência de idioma do aluno (`CA04` / `CT04`) coberta por `student-locale-precedence.test.ts` em 2026-12-26.

## URL Complementar

- Documentação técnica: `apps/lousa-viva/src/app/layout.tsx`, `apps/lousa-viva/src/lib/theme-storage.ts`, `apps/lousa-viva/public/manifest.webmanifest`
- Protótipo / mockup: a produzir na fase de revisão, quando a atividade mudar aparência; anexar aqui a opção aprovada
- Discussões relacionadas: `SDD/DONE/2026-12-15_modo-escuro-global.md` (deixou o 3º estado como futuro), `SDD/DONE/2026-12-22_seletor-idioma-pt-br-en-us.md`, `SDD/DONE/2026-12-15_fix-color-scheme-controles-claros.md`
- Referências de design: [documentação do SearXNG](https://docs.searxng.org/) — [settings_ui](https://docs.searxng.org/admin/settings/settings_ui.html) (estilo `auto`/`light`/`dark`/`black`, padrão `auto`) e [settings_preferences](https://docs.searxng.org/admin/settings/settings_preferences.html) (preferências de tema, idioma e outras, com possibilidade de bloqueio)
- Requisitos originais: pedido de 2026-12-24 — melhoria e padronização da interface web (desktop e mobile)
- Issue / PR relacionado: preencher após abrir o PR
