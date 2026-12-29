#Instruções para o agente antigravity (Gemini) do Google e também para outros agentes - Local

## Padrão de commit
    Formato: `:emoji: <tipo>(<escopo em 1 palavra>): <nº do chamado> - <Assunto resumido> (#<código da FT>)`

    - **Tipos:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `task`
    - **Emojis:**
      - `feat` → ✨ `:sparkles:` | `fix` → 🐛 `:bug:` | `docs` → 📚 `:books:` | `refactor` → ♻️ `:recycle:`
      - `test` → 🧪 `:test_tube:` (add: ✅ `:white_check_mark:`, ok: ✔️ `:heavy_check_mark:`) | `chore`/config → 🔧 `:wrench:`
      - `task` → 🔜 `:soon:` | WIP → 🚧 `:construction:` | texto → 📝 `:pencil:` | acessibilidade → ♿ `:wheelchair:`
      - inicial → 🎉 `:tada:` | tag → 🔖 `:bookmark:` | review → 👌 `:ok_hand:` | revert → 💥 `:boom:`
      - mover/renomear → 🚚 `:truck:` | `package.json` → 📦 `:package:` | add dep → ➕ `:heavy_plus_sign:` | rm dep → ➖ `:heavy_minus_sign:

## Padrão de desenvolvimento

- **Escopo da documentação:** Toda documentação deste subprojeto deve ficar exclusivamente em `brainpower/docs/` (nunca na pasta `docs/` da raiz do repositório).
- **Passo a passo para atualizar/criar documentação:**
  1. Identifique se a alteração pertence ao subprojeto `brainpower/`.
  2. Verifique os arquivos existentes em `brainpower/docs/` (especialmente `regras-negocio.md` e `fluxo-telas.md`).
  3. **Regra de negócio ou comportamento:** atualize `brainpower/docs/regras-negocio.md` (ex.: módulos, links, persistência em `localStorage`).
  4. **Tela, navegação ou interação:** atualize `brainpower/docs/fluxo-telas.md` (incluindo o diagrama Mermaid, se o fluxo mudar).
  5. **Nova área/tema não coberto:** crie um novo arquivo `.md` em `brainpower/docs/` e, se relevante, referencie-o em `brainpower/GEMINI.md`.
  6. Baseie-se sempre no código real de `brainpower/` (ex.: `index.html`, `scripts.js`, `styles.css`, `documentos/`, `audios/`), sem incluir outros subprojetos do repositório.