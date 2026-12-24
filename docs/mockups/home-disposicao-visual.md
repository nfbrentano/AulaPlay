# Mockups — Disposição Visual da Home (`/`, `LauncherClient`)

Documento de referência visual para **RF08 / CA08 / D01 / D02** da SDD `2026-12-22_frontend-home-disposicao-visual.md`.

Todas as opções compartilham os requisitos base da SDD:
- **Coluna única confortável** no desktop (`max-w-6xl`), removendo a grade `lg:grid-cols-3` que dividia a dobra com a extensão Chrome.
- **Sequência honesta** dos títulos (`h1` único no hero, `h2` por seção, sem numeração `"1."`/`"2."` quebrada por listas intermediárias).
- **Extensão Chrome recolhida por padrão** (`<details>` fechado ao final da página, título neutro opcional, nota de celular preservada ao abrir, sem altura extra quando fechado).
- **Estados vazios explícitos** para **Salas Compartilhadas Ativas** e **Meus baralhos recentes** quando não houver itens.
- **`Simulador de Integração (Dev)` fora da faixa do professor**: exibido apenas quando `simulatorEnabled` for `true`, em rodapé/área discreta de desenvolvimento ao final da página.
- **Alvos `>= 44px` (`GameButton`)**, tokens claro/escuro com contraste WCAG AA e zero overflow em `360px`.

---

## Opção A — Topo Enxuto com Atalho PIN na Barra + Hero Ancorado *(Recomendada)*

Foco em **simplicidade máxima acima da dobra** e aproveitamento direto da estrutura atual de `LauncherClient.tsx`.

- **Faixa superior & Hero:**
  - Esquerda: badge `AULAPLAY`, `h1` + subtítulo curto, e botão primário **Importar e gerar jogo** (`#import-heading`) visível logo na dobra (tanto em `1366×768` quanto em `360×640`).
  - Direita (faixa de navegação): **Entrar com Código (PIN)** (`secondary` com destaque índigo, ou `primary` caso **D02** escolha cartão próprio — ver abaixo) + **Dashboard** (`secondary`), separador vertical (`w-px`), e controles utilitários (`PT-BR/EN-US`, `Tema`, `UserMenu`).
- **Fluxo vertical (Desktop e 360px):**
  1. Hero + faixa de utilidades/atalhos
  2. **Importar Aula** (protagonista, `submitBtn` primário)
  3. **Salas Compartilhadas Ativas** (lista ou estado vazio orientativo)
  4. **Meus baralhos recentes** (organizador ou estado vazio orientativo)
  5. **Conectar slides do navegador (opcional)** (`<details>` fechado por padrão, ocupa apenas a linha de título)
  6. *(Se `simulatorEnabled`)* Faixa discreta `Área de Desenvolvimento` no rodapé com link `/dev/stacy-simulator`.

```text
[ Desktop 1366x768 ]
+----------------------------------------------------------------------------------+
| [AULAPLAY]                                   [PIN] [Dashboard] | [PT|EN] [Tema]  |
| Transforme sua aula em jogo em 1 clique                                          |
| Importe imagens/prints, PDF ou PowerPoint...                                     |
| [ ▶ Importar e gerar jogo ]                                                      |
+----------------------------------------------------------------------------------+
| Importar Aula (Imagens/Prints, PDF, PPTX, Texto ou JSON)                         |
|   [ Fotos/Prints ]  [ Título ]  [ Arquivo ]  [ Qtd ]  [ Colar texto ]            |
|                                                [ ▶ Importar e Gerar Jogo ]       |
+----------------------------------------------------------------------------------+
| Salas Compartilhadas Ativas · (lista ou cartão vazio orientativo)                |
+----------------------------------------------------------------------------------+
| Meus baralhos recentes · (organizador ou cartão vazio orientativo)               |
+----------------------------------------------------------------------------------+
| ▸ Conectar slides do navegador (opcional) — Extensão Chrome Desktop              |
+----------------------------------------------------------------------------------+

[ Mobile 360x640 ]
+--------------------------------------+
| [AULAPLAY]                           |
| Transforme sua aula em jogo...       |
| Subtítulo enxuto                     |
| [ ▶ Importar e gerar jogo ]          |
| [ PIN ]  [ Dashboard ]               |
| [ PT | EN ]  [ Tema ]  [ Usuário ]   |
+--------------------------------------+
| Importar Aula ...                    |
```

---

## Opção B — Hero Dual-Path (Cartão de Importar + Cartão Rápido de PIN/Dashboard)

Foco em **separar visualmente "Criar aula" de "Voltar / Entrar em sala"** com um cartão compacto dedicado ao lado/abaixo do hero.

- **Faixa superior (só navegação global):**
  - `AULAPLAY` à esquerda; `Dashboard`, `PT-BR/EN-US`, `Tema`, `UserMenu` à direita (sem competir com a ação principal).
- **Dobra (Hero + Ação Secundária):**
  - `h1` + subtítulo + CTA primário **Importar e gerar jogo** (`#import-heading`) à esquerda.
  - Cartão compacto **Já tem uma sala ou código?** à direita (abaixo no `360px`) com **Entrar com Código (PIN)** e atalho para **Dashboard**.
- **Demais blocos:** mesma ordem da Opção A (`Importar Aula` → `Salas Ativas` → `Meus Baralhos` → `Extensão recolhida` → `Dev footer`).

```text
[ Desktop 1366x768 ]
+----------------------------------------------------------------------------------+
| AULAPLAY                                           [Dashboard] [PT|EN] [Tema]    |
+---------------------------------------------------+------------------------------+
| Transforme sua aula em jogo em 1 clique           | Já tem código ou turma?      |
| Importe imagens, PDF, PowerPoint ou texto.        | [ Entrar com Código (PIN) ]  |
| [ ▶ Importar e gerar jogo ]                       | [ Abrir Dashboard ]          |
+---------------------------------------------------+------------------------------+
| Importar Aula ...                                                                |
+----------------------------------------------------------------------------------+
```

---

## Opção C — Hero Compacto Sem Botão-Âncora Duplicado (Foco Direto no Formulário)

Foco em **reduzir altura vertical do hero** para que o botão **Importar e Gerar Jogo** do próprio formulário já apareça acima da dobra no desktop (`1366×768`) sem precisar de um botão intermediário de rolagem.

- **Hero:** título + subtítulo em 1 faixa enxuta (com barra de atalhos `PIN`, `Dashboard`, `PT|EN`, `Tema`, `UserMenu`), e o formulário **Importar Aula** inicia imediatamente abaixo, com o CTA primário no formulário (e um link/botão âncora apenas em mobile `< 640px` caso a altura ultrapasse `640px`).
- **Demais blocos:** mesma ordem (`Importar Aula` → `Salas Ativas` → `Meus Baralhos` → `Extensão recolhida` → `Dev footer`).

```text
[ Desktop 1366x768 ]
+----------------------------------------------------------------------------------+
| [AULAPLAY] Transforme sua aula em jogo...     [PIN] [Dashboard] | [PT|EN] [Tema] |
+----------------------------------------------------------------------------------+
| Importar Aula (Imagens/Prints, PDF, PPTX, Texto ou JSON)                         |
|   ... (formulário imediatamente visível na dobra) ...                            |
|                                                [ ▶ Importar e Gerar Jogo ]       |
+----------------------------------------------------------------------------------+
```

---

## Comparativo Rápido para Decisão (D01 e D02)

| Critério | Opção A (Topo Enxuto + CTA Hero) | Opção B (Hero Dual-Path com Cartão PIN) | Opção C (Hero Ultra-Compacto) |
|---|---|---|---|
| **CTA primário no hero (RF01)** | Sim, botão explícito em desktop e mobile | Sim, botão no hero + cartão lateral de retorno | Somente âncora no mobile (desktop usa submit direto) |
| **Entrada por PIN (D02)** | Botão na barra superior | Cartão dedicado na dobra ("Já tem código?") | Botão discreto/secundário na barra superior |
| **Altura acima da dobra** | Média (~220px hero) | Média-alta (grid 2 colunas no hero) | Mínima (~110px hero) |
| **Delta sobre `LauncherClient.tsx`** | Baixo — evolui o cabeçalho atual | Médio — adiciona cartão na dobra | Baixo — comprime o cabeçalho atual |
