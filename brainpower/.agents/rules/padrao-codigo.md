---
description: Padrões técnicos e de código do subprojeto BrainPower
---

# Padrões Técnicos — BrainPower

1. **Stack:** HTML, CSS e JavaScript puro (`index.html`, `styles.css`, `scripts.js`), sem frameworks ou build steps.
2. **Estrutura de módulos:** Cada módulo usa `.module`, botão `.module-btn` e conteúdo `.module-content`.
3. **Identificação de aulas:** Cada item controlável `<li>` deve ter um atributo `data-id` único (ex.: `aula1.1`) e checkbox `.complete-checkbox`.
4. **Persistência:** O progresso é salvo exclusivamente no `localStorage` sob a chave `completedItems` no formato JSON `{ "<data-id>": true | false }`.
5. **Mídias e links:**
   - Links externos (YouTube) e PDFs locais em `documentos/` devem abrir em nova aba (`target="_blank"`).
   - Use sempre caminhos relativos para funcionar no XAMPP e no GitHub Pages.
6. **Idioma:** Mantenha textos, comentários e documentação em português (pt-BR).
