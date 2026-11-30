# AGENTS.md

Regras deste repositório para agentes de código e para quem contribui.

- Isto é o site estático da Mexerica (mexerica.app). O HTML em `site/` é a fonte: edite os arquivos direto. Não há build.
- Só `site/` vai ao ar. Mantenha `assets.directory: "./site"` em `wrangler.jsonc` e o `.assetsignore` da raiz com apenas `*`.
- Texto que existe nas três línguas da landing (`index.html`, `pt/index.html`, `es/index.html`) muda nos três arquivos, com a mesma estrutura.
- Valide com `node tools/check.mjs` e, ao mexer em `tools/site-publish/`, com `node --test tools/site-publish/publish.test.mjs`. Requer Node 24.
- Mudança em `.github/`, `tools/site-publish/` ou `wrangler.jsonc` altera a publicação: só por pull request com revisão de segurança dedicada.
- Nada de segredo, token, conta, hostname interno ou dado pessoal em código, teste, doc, commit ou pull request. Chaves públicas de navegador (analytics e login) já aparecem no HTML e têm exceção restrita em `tools/site-publish/gitleaks.toml`.
- Código de terceiros copiado ganha uma linha em `THIRD_PARTY.md` (origem, versão, licença). Preserve `LICENSE`, `NOTICE` e a atribuição ao Codync.
- Nome, logo, mascote e personagens são marcas da Mexerica e ficam fora da licença do código: veja `TRADEMARK.md`.
