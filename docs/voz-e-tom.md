# Guia de voz e tom do AulaPlay

Vale para todo texto de interface, em pt-BR e en-US. Os textos ficam em `apps/lousa-viva/src/lib/i18n/`; nunca escreva texto direto no componente.

## Princípios

1. Diga o que aconteceu e o que fazer agora.
2. Frase curta, palavra comum. Se dá para cortar, corte.
3. Trate a pessoa por "você", professor ou aluno.

| | Professor | Aluno |
|---|---|---|
| Tom | Direto e cordial | Mais leve, com incentivo |
| Exemplo | "Não foi possível abrir a sala. Tente de novo." | "Quase lá! A resposta correta é B." |
| Evite | Jargão técnico | Ironia, culpa ("você errou o PIN") |

## Maiúsculas

Só a primeira palavra e nomes próprios: "Revelar resposta", não "Revelar Resposta". Vale para título, botão, aba e etiqueta, nos dois idiomas. Nomes de dinâmica são nomes próprios: Cabo de Guerra, Crypto Hack.

## Botões

Verbo que diz o resultado, com até três palavras quando der.

| Use | Não use |
|---|---|
| Criar escola | OK, Enviar, Confirmar |
| Excluir baralho / Manter baralho | Sim / Não |
| Tentar de novo | Tentar novamente, Recarregar |
| Salvando… | Processando… |

## Erros

O que houve + como resolver, sempre com um botão de saída. Nunca mostre pilha, código, chave nem nome de serviço (Firestore, Firebase, CORS). O detalhe técnico vai para o console.

| Use | Não use |
|---|---|
| "Não foi possível carregar o histórico. Verifique a internet e tente de novo." | "Não foi possível carregar o histórico de partidas do Firestore." |
| "Digite os 6 números do PIN." | "Entrada inválida." |

Exceção: a aba Chaves de IA do admin cita Gemini e NVIDIA, porque o administrador escolhe entre eles.

## Vazio, carregando e sucesso

- **Vazio:** o que vai aparecer ali + a próxima ação. "Nenhuma partida finalizada ainda. Ao terminar um jogo, o relatório aparece aqui." + botão "Começar uma aula".
- **Carregando:** diga o quê, com reticências (…). "Carregando histórico…"
- **Sucesso:** o que mudou, sem "com sucesso". "Escola criada."

## Glossário

Um termo por conceito.

| Conceito | pt-BR | en-US | Não use |
|---|---|---|---|
| Conjunto de perguntas salvo | baralho | deck | deck (em pt), aula |
| Material ou encontro com a turma | aula | lesson | — |
| Item que o aluno responde | pergunta | question | questão |
| Alternativa certa | resposta correta | correct answer | gabarito, answer key |
| Espaço ao vivo com PIN | sala | room | sessão |
| Uma rodada completa do jogo | partida | game | sessão, match |
| Número que dá entrada na sala | PIN | PIN | código |
| Celular, tablet ou computador do aluno | aparelho | device | dispositivo |
| Peça da Memória, Cartas de Fala e Cartas da Sorte | carta | card | card (em pt) |
| Peça dos Flash Cards | cartão | card | card (em pt) |
| Formato do jogo | dinâmica | game mode | modo |
| Tela de preparação da partida | lobby | lobby | — |
| Quem joga pelo aparelho | aluno | student | participante |

"Código" continua certo para código BNCC e QR Code.

## Símbolos

Não use caractere como ícone (☰ ✓ ✕ ★ →). Use `UiIcons`. Setas são aceitas só para citar teclas de atalho.
