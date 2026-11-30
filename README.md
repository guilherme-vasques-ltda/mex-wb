# Site Mexerica

Código do site [mexerica.app](https://mexerica.app): páginas estáticas em HTML, CSS e um JavaScript pequeno, servidas por um Worker da Cloudflare em inglês, português e espanhol. Não tem build nem runtime: o HTML é a fonte.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `site/` | Tudo o que vai ao ar: páginas, imagens, fontes, `robots.txt`, `sitemap.xml` e `llms.txt` |
| `worker/index.js` | Worker que serve `site/`, abre as páginas legais sem redirecionar e define os cabeçalhos de segurança |
| `wrangler.jsonc` | Configuração do Worker e dos domínios; nunca guarde conta, zona ou segredo aqui |
| `.assetsignore` | Só `*`: se `assets.directory` deixar de ser `./site`, a publicação para em vez de expor arquivos do repositório |
| `tools/check.mjs` | Checagem do site (links, SEO, JSON-LD, cabeçalhos, rotas) |
| `tools/site-publish/` | Montagem do pacote e verificação da publicação ([OPERACAO.md](tools/site-publish/OPERACAO.md)) |

Cada texto que existe nas três línguas da landing (`index.html`, `pt/index.html`, `es/index.html`) muda nos três arquivos.

## Rodar e conferir

Requer Node 24.

```sh
npx wrangler dev          # servidor local em http://127.0.0.1:8787
node tools/check.mjs      # em outro terminal; sem o servidor, usa o Worker local
node --test tools/site-publish/publish.test.mjs
```

## Contribuir

Abra um pull request com a mudança e o motivo. A CI roda sem segredos e com token só de leitura. Mudanças em `.github/` e em `tools/site-publish/` mexem na publicação e pedem revisão de segurança dedicada. Não envie chaves, tokens nem dados pessoais.

## Licença

O código está sob [Apache-2.0](LICENSE); veja o [NOTICE](NOTICE). O site começou como fork do [Codync](https://github.com/leepokai/Codync) (Apache-2.0). O nome, a logo, o mascote, os personagens e as demais imagens da Mexerica, e os textos editoriais, ficam fora da licença: veja o [TRADEMARK.md](TRADEMARK.md). Fontes, ícones e outros materiais de terceiros estão em [THIRD_PARTY.md](THIRD_PARTY.md).
