# Fluxo de Telas — BrainPower

Este documento descreve a navegação e as interações do projeto **Curso BrainPower** (`brainpower/`).

## 1. Diagrama de Fluxo

```mermaid
flowchart TD
    Inicio["Página Principal<br/>brainpower/index.html"]
    Inicio -->|"DOMContentLoaded"| Load["loadCompletionStatus()<br/>Lê localStorage.completedItems"]
    Load --> Lista["Lista de Módulos (.module)"]

    Lista -->|"Clique em .module-btn"| Toggle["Alterna exibição<br/>(.module-content: block/none)"]
    Toggle --> Itens["Aulas e Materiais (li[data-id])"]

    Itens -->|"Clique em checkbox"| Save["updateCompletionStatus()<br/>Salva em localStorage"]
    Itens -->|"Link de aula/mentoria"| YT["Vídeo no YouTube<br/>(nova aba)"]
    Itens -->|"Link de documento"| PDF["PDF local em documentos/<br/>(nova aba)"]
```

## 2. Descrição das Telas e Interações

### 2.1 Página Principal (`brainpower/index.html`)
1. Ao carregar a página (`DOMContentLoaded`), o `scripts.js` lê `completedItems` do `localStorage` e marca os checkboxes das aulas já concluídas.
2. O usuário visualiza os botões dos módulos (ex.: *Boas-vindas BrainLab*, *Complementos e Mentorias BrainLAB*, *Módulo 1*, *Módulo 2*, etc.).
3. Ao clicar em um botão `.module-btn`, o conteúdo daquele módulo é exibido ou ocultado.
4. Dentro do módulo aberto, o usuário pode:
   - Marcar/desmarcar o checkbox `.complete-checkbox` para registrar a conclusão da aula.
   - Clicar em **ASSISTIR AULA** (ou links de mentoria/TED) para abrir o vídeo no YouTube em nova aba.
   - Clicar nos links de **Complementos e Mentorias** para abrir os PDFs em `brainpower/documentos/` em nova aba.
