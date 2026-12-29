# Regras de Negócio — BrainPower

Este documento descreve as regras de negócio do projeto **Curso BrainPower** (`brainpower/`), baseado em `index.html`, `styles.css`, `scripts.js`, `documentos/` e `audios/`.

## 1. Estrutura de Módulos

- **RN-01 — Organização por Módulos:** O conteúdo do curso é agrupado em blocos expansíveis (`.module`), cada um com um botão de cabeçalho (`.module-btn`) e um contêiner de conteúdo (`.module-content`).
- **RN-02 — Expansão/Recolhimento:** Ao clicar em `.module-btn`, a visibilidade do `.module-content` imediatamente seguinte alterna entre `block` e `none` (`scripts.js`).
- **RN-03 — Liberação Progressiva:** Conforme orientação da aula bússola (`aula0.1`), os módulos do BrainLAB seguem liberação semanal a partir da aula inaugural.

## 2. Itens de Aula e Materiais

- **RN-04 — Identificação Única:** Cada aula/item controlável possui um atributo `data-id` no elemento `<li>` (ex.: `aula0.1`, `aula1.1`, `aula2.1`).
- **RN-05 — Links Externos:** Aulas em vídeo e mentorias abrem links do YouTube em nova aba (`target="_blank"`).
- **RN-06 — Documentos Locais:** Materiais complementares ficam em `brainpower/documentos/` e abrem em nova aba (`apostila_brainlab.pdf`, `proposito_de_vida_2_0.pdf`, `cronograma.pdf`, `guia_brainlab.pdf`).
- **RN-07 — Áudios Locais:** O diretório `brainpower/audios/` armazena gravações de boas-vindas e mentorias em formato `.mp3` (além da subpasta `modulo1/`).

## 3. Persistência de Progresso

- **RN-08 — Marcação de Conclusão:** Itens com `<input type="checkbox" class="complete-checkbox">` permitem ao aluno marcar/desmarcar a aula como concluída.
- **RN-09 — Armazenamento Local:** O status é salvo no `localStorage` do navegador sob a chave `completedItems`, no formato JSON `{ "<data-id>": true | false }`.
- **RN-10 — Restauração Automática:** No evento `DOMContentLoaded`, a função `loadCompletionStatus()` lê `completedItems` do `localStorage` e restaura o estado `checked` de cada checkbox correspondente ao `data-id`.
- **RN-11 — Escopo do Estado:** Por usar `localStorage`, o progresso é salvo apenas no navegador/dispositivo atual, sem sincronização com servidor ou autenticação.
