# [UI] Frontend da home: disposição visual clara e hierarquia de entrada

> **Status:** Concluído
> **Autor:** <!-- nome da pessoa responsável, não do agente --> · **Revisor:** · **Criada em:** 2026-12-22 · **Atualizada em:** 2026-12-23

## Detalhes da Atividade

- **O que precisa ser feito:** Reorganizar a home (`/`, `LauncherClient.tsx`) para uma disposição visual com hierarquia de verdade: hero curto com uma chamada primária, formulário de importação como protagonista, entrada por PIN/Dashboard como caminhos curtos e secundários, salas ativas/baralhos com estado vazio próprio, e o bloco da extensão Chrome rebaixado a conteúdo secundário recolhido. Funciona igual no desktop, na lousa e no celular.
- **Problema e evidência (confirmado em produção — `https://aulaplay-web.web.app/` em 2026-12-22):**
  - `<details>` da extensão Chrome **aberto por padrão** (`"open": true`): passo a passo de instalação e download do `.zip` visíveis sem nenhuma ação do professor.
  - Ordem dos `h2` fora de sequência: `"1. Importar Aula"` → `"Meus baralhos recentes"` → `"2. Conectar Slides do Navegador"` — o bloco numerado como "2" aparece depois dos baralhos, quebrando a lógica de leitura.
  - Cabeçalho mistura controles de peso diferente na mesma faixa: `PT-BR`, `EN-US`, `Modo Escuro` e `Sair` convivem com `Dashboard`, `Entrar com Código (PIN)`, `Histórico` e `Admin` — 8 itens sem hierarquia.
  - Entrada por PIN/Dashboard é apenas link discreto no topo; não há botão ou cartão de retorno acima da dobra para professor que voltou.
  - `h1` único ("Transforme sua aula em jogo em 1 clique") sem subtítulo de apoio e sem chamada primária visível antes do formulário.
  - Nenhum estado vazio documentado para "Meus baralhos recentes" (há baralhos reais na sessão de teste; comportamento sem baralhos não verificado em produção).
  - Em `LauncherClient.tsx` (1.177 linhas): grade `lg:grid-cols-3` divide a dobra entre formulário (2/3) e coluna da extensão (1/3), que fica permanentemente visível mesmo com o `<details>` aberto.
- **Impacto de não fazer:** Professor novo não distingue o primeiro passo do opcional (extensão), a ação principal (importar e gerar jogo) fica enterrada dentro do formulário, o caminho de retorno (PIN/Dashboard) compete com um toggle de dev no topo e a home parece ferramenta técnica, não produto de sala de aula.
- **Para quem é destinado:** Professor que chega à home (logado ou não) para criar uma aula ou voltar a uma sala; dev apenas como mantenedor.
- **História de usuário:** Como professor abrindo o AulaPlay, quero ver em segundos o caminho principal (importar e jogar) separado dos opcionais (extensão, dev), para começar a aula sem ler tudo.
- **Como saberemos que deu certo:** A chamada primária da home fica visível sem rolar em 1366x768 e em 360x640; a extensão fica recolhida por padrão e ocupa zero altura visível até ser aberta; a área da dobra contém no máximo 2 ações primárias (importar/gerar e entrar com PIN/Dashboard); salas ativas e baralhos têm estado vazio com orientação quando não existem; o bloco "Simulador (Dev)" sai da faixa de ações do professor; mockup aprovado antes do código; `typecheck`, `lint`, `test`, `build:static` com 0 erros.

## Requisitos da Atividade

### Requisitos funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RF01 | Hero enxuto no topo: título atual + subtítulo + uma chamada primária ("Importar e gerar jogo") que rola/ancora até o formulário de importação; nenhuma outra ação primária na dora além do atalho de entrada por PIN/Dashboard. | P0 | CA01 |
| RF02 | Reordenar a faixa de ações do cabeçalho: Dashboard e Entrar com Código/PIN com destaque de caminho curto; idioma e tema permanecem como controles discretos; o toggle "Simulador de Integração (Dev)" sai do cabeçalho do professor e passa a figurar apenas quando habilitado por variável de ambiente, em área própria de dev. | P0 | CA02 |
| RF03 | Formulário "Importar Aula" como protagonista: coluna única de largura confortável no desktop (sem dividir a dobra com a extensão), mantendo campos, validações e envio exatamente como hoje. | P0 | CA03 |
| RF04 | Bloco da extensão rebaixado: `<details>` fechado por padrão, título neutro ("Conectar slides do navegador — opcional"), instruções e download do `.zip` visíveis apenas ao abrir; nota de celular preservada; nenhuma altura da dora consumida quando fechado. | P0 | CA04 |
| RF05 | Salas ativas e baralhos salvos com estado vazio: quando não há itens, exibir cartão leve explicando o que aparecerá ali (sem erro, sem área em branco); quando existem, manter o comportamento atual de listagem/retomada. | P0 | CA05 |
| RF06 | Sequência honesta: remover a numeração "1./2." dos títulos ou reordenar os blocos para que a ordem visual siga a numeração (importar antes de conectar) em desktop e celular. | P1 | CA06 |
| RF07 | Mobile-first: em 360px, a ordem de renderização é hero, ações curtas (PIN/Dashboard), formulário de importação, estado vazio/listas, extensão recolhida por último; sem rolagem horizontal e alvos >= 44px. | P0 | CA07 |
| RF08 | Apresentar 2-3 opções de mockup da nova home (desktop e celular) antes do código, usando tokens do tema; a escolhida vira referência registrada nesta SDD. | P0 | CA08 |

### Requisitos não-funcionais

| ID | Descrição | Prioridade | CAs |
|----|-----------|------------|-----|
| RNF01 | Hierarquia visual via tokens do tema claro/escuro: no máximo 2 ações primárias visíveis por tela da home; espaçamentos e tamanhos seguem o padrão do app; nenhum hex fixo novo. | P0 | CA09 |
| RNF02 | Zero mudança funcional de ingestão: campos, limites (15 imagens, 15MB/512KB), geração de questões e submissão permanecem idênticos; apenas disposição visual muda. | P0 | CA10 |
| RNF03 | Textos continuam de `t.launcher.*` (pt-BR/en-US); novos rótulos/estados vazios entram nos dicionários, 0 string crua. | P0 | CA11 |
| RNF04 | Acessibilidade: ordem de leitura faz sentido sem CSS, cabeçalhos em sequência (`h1` único, `h2` por seção), foco visível, contraste AA nos dois temas. | P1 | CA12 |
| RNF05 | Zero regressão: `typecheck`, `lint`, `test`, `build:static` com 0 erros; home carrega com o mesmo número de requisições essenciais de hoje (sem recurso novo pesado). | P0 | CA13 |

### Dependências técnicas

- `apps/lousa-viva/src/app/page.tsx` — invólucro da home.
- `apps/lousa-viva/src/components/LauncherClient.tsx` — hero, cabeçalho de ações, grade principal, formulário de importação, bloco da extensão, salas ativas.
- `apps/lousa-viva/src/lib/i18n/pt-br.ts` / `en-us.ts` — chaves `t.launcher.*` existentes e novas (estados vazios, rótulos do hero).
- `apps/lousa-viva/src/components/game/` + botões padronizados da SDD de botões/ícones (`GameButton` já usado no Launcher) — base visual a reaproveitar.
- `apps/lousa-viva/src/lib/env.ts` — flag do simulador dev (`isStacySimulatorEnabled`).
- Build estático: `apps/lousa-viva/out/index.html` como referência do conteúdo atual.

### Recursos necessários

- Pessoa dev frontend do app `lousa-viva`.
- Mockups (2-3 opções, desktop e celular) aprovados pelo PO antes da implementação.
- Capturas nos dois temas e nas duas larguras como evidência.

## Critérios de Aceitação / Entregas

- [x] **CA01:** Dado a home aberta em 1366x768 e depois em 360x640, quando observo a primeira tela sem rolar, então a chamada primária (importar/gerar) está visível nas duas, e a dobra contém no máximo essa ação mais o atalho de PIN/Dashboard. *(Validado por SSR em `home-layout-hierarchy.test.ts` e capturas no navegador em desktop e mobile.)*
- [x] **CA02:** Dado o cabeçalho renderizado com simulador desabilitado, quando comparo com a versão anterior, então "Simulador de Integração (Dev)" não aparece na faixa de ações do professor; com a flag ligada, aparece apenas em área própria de dev.
- [x] **CA03:** Dado o formulário de importação na nova disposição, quando preencho e envio com imagens, arquivo e texto como hoje, então o comportamento é idêntico (mesmas validações e limites), com o formulário em coluna confortável no desktop.
- [x] **CA04:** Dado o bloco da extensão na home carregada, quando a página termina de abrir, então o `<details>` está fechado por padrão e sua altura visível é apenas a linha de título; ao abrir, instruções e download aparecem como hoje.
- [x] **CA05:** Dado professor sem salas ativas e sem baralhos, quando a home carrega, então os cartões dessas áreas mostram estado vazio orientando o que aparecerá ali; com itens existentes, listam/retomam como hoje.
- [x] **CA06:** Dado os títulos das seções, quando leio a home do topo ao fim em desktop e celular, então a numeração (se mantida) corresponde à ordem visual real de importar antes de conectar.
- [x] **CA07:** Dado viewport de 360px, quando percorro a home, então a ordem é hero, ações curtas, formulário, listas/estados vazios e extensão por último; sem rolagem horizontal; alvos >= 44px. *(Ordem DOM, `GameButton` >= 44px e captura mobile em `http://localhost:3000/` validados sem overflow horizontal.)*
- [x] **CA08:** Dado o início do trabalho, quando as opções de mockup são apresentadas, então existem ao menos 2 opções distintas (desktop e celular) e a escolhida fica registrada nesta SDD antes do código. *(3 opções documentadas em `docs/mockups/home-disposicao-visual.md`; Opção A escolhida pelo PO em D01.)*
- [x] **CA09:** Dado os dois temas ativos, quando inspeciono a home, então hierarquia e cores vêm dos tokens com contraste AA e nenhuma ação secundária usa estilo de primária.
- [x] **CA10:** Dado uma importação ponta a ponta após a entrega, quando o jogo é gerado, então o fluxo funciona como antes (CA03) e nenhum campo/limite mudou.
- [x] **CA11:** Dado idioma en-US ativo, quando percorro hero, estados vazios e extensão, então todos os textos vêm do dicionário, sem string crua.
- [x] **CA12:** Dado navegação por teclado/leitor na home, quando percorro de cima a baixo, então a ordem de leitura é coerente, há um único `h1`, `h2` por seção e foco visível.
- [x] **CA13:** Dado a entrega finalizada, quando rodo `typecheck`, `lint`, `test`, `build:static` e abro a home nos dois temas e larguras, então tudo passa com 0 erros, console limpo e capturas anexadas como evidência. *(Checagens automatizadas `tsc --noEmit`, `eslint src`, `vitest run` [29 arquivos, 211/211] e `node scripts/build-static.mjs` aprovadas com 0 erros; capturas desktop e mobile validadas no navegador.)*

## O que a atividade não inclui

- Mudanças no formulário de importação (campos, validações, geração de questões): motivo: escopo visual; regras já entregues em SDDs de ingestão.
- Redesign das telas de Lobby/Arena/Resultado: motivo: SDDs próprias de consistência visual.
- Novo branding/logo da home: motivo: decisão de identidade fora do escopo; o espaço não deve inviabilizar depois.
- Landing page pública separada do app: motivo: outra iniciativa; a home do professor permanece a única.

### Considerado para o futuro (P2)

- Vídeo curto demonstrativo embutido na home (primiro uso).
- Tour de primeiro acesso (onboarding em passos).
- Atalho "retomar última sala" no hero quando existir.

## Dúvidas em aberto

| # | Dúvida | Responsável (PO/dev/design) | Bloqueante? | Resposta | Data resposta |
|---|--------|-------------|-------------|----------|---------------|
| D01 | Qual das opções de mockup da home é a escolhida? | PO | Sim | **Opção A — Topo enxuto com CTA no hero + PIN/Dashboard na barra superior** (`docs/mockups/home-disposicao-visual.md`). | 2026-12-23 |
| D02 | A entrada por PIN fica como cartão próprio na dobra ou apenas link discreto no cabeçalho? | PO | Não | **Botão secundário de destaque (`accent="indigo"`) na barra superior**, deixando o CTA de importar como ação primária na dobra. | 2026-12-23 |

## Sugestões de casos de teste

| # | Cenário | Tipo (unit/integração/e2e/manual) | Cobre | Passos | Resultado esperado |
|---|---------|-----------------------------------|-------|--------|--------------------|
| CT01 | Dobra com hierarquia nas duas larguras | manual/captura | CA01 | Abrir home em 1366x768 e 360x640 sem rolar. | Chamada primária visível nas duas; <= 2 ações primárias na dobra. |
| CT02 | Toggle dev fora da faixa do professor | manual | CA02 | Renderizar home com simulador desligado e ligado. | Fora da faixa quando desligado; em área dev quando ligado. |
| CT03 | Fluxo de importação intacto | manual/e2e | CA03, CA10 | Importar com imagem, arquivo e texto colado. | Mesmas validações/limites; jogo gerado como antes. |
| CT04 | Extensão recolhida por padrão | manual | CA04 | Carregar home e medir o bloco da extensão. | Fechada; altura visível só o título; abre com instruções/download. |
| CT05 | Estados vazios de salas/baralhos | manual | CA05 | Abrir home sem salas/baralhos e depois com itens. | Cartão orientativo no vazio; listagem/retomada quando existirem. |
| CT06 | Ordem coerente dos blocos | manual | CA06 | Ler a home do topo ao fim nas duas larguras. | Numeração (se mantida) bate com a ordem visual. |
| CT07 | Mobile sem overflow e alvos grandes | e2e/manual | CA07 | Percorrer home em 360px por toque. | Ordem definida; sem rolagem horizontal; alvos >= 44px. |
| CT08 | Mockups antes do código | manual | CA08 | Apresentar opções e registrar escolha. | >= 2 opções distintas; escolha registrada antes da implementação. |
| CT09 | Hierarquia só com tokens | manual/estático | CA09 | Inspecionar estilos da home nos dois temas. | Tokens apenas; contraste AA; sem secundária com estilo primário. |
| CT10 | Localização dos textos novos | unit/manual | CA11 | Percorrer home em en-US. | Novos textos via dicionário; 0 string crua. |
| CT11 | Acessibilidade da leitura | manual | CA12 | Percorrer por teclado/leitor a home. | Ordem coerente; `h1` único; `h2` por seção; foco visível. |
| CT12 | Não regressão e evidência | build/captura | CA13 | Rodar `typecheck`, `lint`, `test`, `build:static` e capturar temas/larguras. | 0 erros; console limpo; capturas anexadas. |

## URL Complementar

- Documentação técnica:
  - `apps/lousa-viva/src/app/page.tsx`
  - `apps/lousa-viva/src/components/LauncherClient.tsx`
  - `apps/lousa-viva/src/lib/i18n/pt-br.ts`
  - `apps/lousa-viva/src/lib/env.ts`
  - `apps/lousa-viva/out/index.html`
- Protótipo / mockup: **Opção A — Topo enxuto com CTA no hero + PIN/Dashboard na barra superior** (D01) e **PIN como botão secundário índigo na barra superior** (D02) — especificação visual em [home-disposicao-visual.md](file:///Users/natanaelfernandogattibrentano/stacy-addons/docs/mockups/home-disposicao-visual.md).
- Discussões relacionadas: `SDD/2026-12-22_frontend-botoes-padronizados-e-icones-por-jogo.md`, `SDD/2026-12-22_frontend-consistencia-telas-de-jogo.md`, `SDD/2026-12-22_seletor-idioma-pt-br-en-us.md`
- Referências de design: `SDD/DONE/2026-12-15_paleta-cores-foco-engajamento.md`, `SDD/DONE/2026-12-15_otimizacao-dispositivos-moveis-frontend.md`, `SDD/DONE/2026-12-14_melhorias-interacao-touch-e-mouse.md`
- Requisitos originais: pedido de 2026-12-22 — navegar pelo app e melhorar a disposição visual da home.
- Issue / PR relacionado: preencher após abrir o PR.
