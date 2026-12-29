---
description: Padrão de documentação do subprojeto BrainPower
---

# Documentação — BrainPower

1. **Escopo:** Toda documentação deste subprojeto fica exclusivamente em `brainpower/docs/` (nunca na pasta `docs/` da raiz).
2. **Arquivos principais:**
   - `regras-negocio.md` — regras de módulos, links externos, documentos/áudios locais e persistência em `localStorage`.
   - `fluxo-telas.md` — navegação e interações da tela principal com diagrama Mermaid.
3. **Passo a passo ao alterar o projeto:**
   1. Verifique se a mudança afeta regras de negócio ou fluxo de telas.
   2. Atualize `regras-negocio.md` e/ou `fluxo-telas.md` (ou crie um novo `.md` em `brainpower/docs/` para temas novos).
   3. Baseie-se sempre no código real de `brainpower/` (`index.html`, `scripts.js`, `styles.css`, `documentos/`, `audios/`).
