# Procedência e atribuições

Material de terceiros presente nesta cópia: código ou arquivos copiados (mesmo com ajustes), ativos (fontes, ícones, logos) e dependências. A licença Apache-2.0 do repositório não se estende por inferência a esses materiais. Conferido em 30/11/2026. Não é parecer jurídico.

## Código

| Material | Onde | Origem | Licença |
|---|---|---|---|
| Base derivada do Codync | estrutura e código do site | [leepokai/Codync](https://github.com/leepokai/Codync), titular Po Kai Lee | Apache-2.0 (aviso preservado em `NOTICE`) |
| Wrangler 4.167.0 | dependência de `tools/site-publish/package.json`, instalada pelo lockfile; nada vendorizado | [cloudflare/workers-sdk](https://github.com/cloudflare/workers-sdk) | MIT ou Apache-2.0 |
| Open Code Review 1.14.0 | ferramenta de revisão de código usada pelos mantenedores; só o binário oficial é baixado, e nenhum arquivo dela está nesta árvore | [alibaba/open-code-review](https://github.com/alibaba/open-code-review) | Apache-2.0 |
| Gitleaks 8.30.1 | varredura de segredos na CI; binário baixado e verificado por SHA-256, nenhum arquivo copiado | [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | MIT |

A cena "Como funciona" (`site/assets/cena-berga.js` e `cena-berga.css`) é código próprio da Mexerica, sem código nem dependência de terceiros.

## Fontes

| Arquivo | Fonte | Licença |
|---|---|---|
| `site/assets/fonts/dm-sans-latin.woff2` | DM Sans, The DM Sans Project Authors ([googlefonts/dm-fonts](https://github.com/googlefonts/dm-fonts)) | SIL Open Font License 1.1, texto em `site/assets/fonts/OFL-DMSans.txt` |
| `site/assets/fonts/nunito-latin.woff2` | Nunito, The Nunito Project Authors ([googlefonts/nunito](https://github.com/googlefonts/nunito)) | SIL Open Font License 1.1, texto em `site/assets/fonts/OFL-Nunito.txt` |

## Ícones e logos de terceiros

São marcas dos respectivos titulares, usadas só para indicar compatibilidade. Arquivos locais; nada vem de CDN.

| Arquivos em `site/assets/` | Origem | Licença |
|---|---|---|
| `logo-claude.svg`, `logo-codex.svg`, `logo-gemini.svg`, `logo-x.svg` | [Simple Icons](https://github.com/simple-icons/simple-icons) | CC0 1.0 |
| `app-gmail.svg`, `app-notion.svg`, `app-hubspot.svg`, `app-stripe.svg`, `app-github.svg`, `app-shopify.svg`, `app-google-calendar.svg`, `app-mcp.svg` | Simple Icons 16.36.0 | CC0 1.0 |
| `app-slack.svg` | Simple Icons 13.21.0 (a última versão que ainda o tinha) | CC0 1.0 |
| `logo-cursor.svg`, `logo-grok.svg`, `logo-opencode.svg` | [Lobe Icons](https://github.com/lobehub/lobe-icons), LobeHub | MIT |

A licença do pacote de ícones não transfere direito sobre a marca representada.

### Lobe Icons (MIT)

    MIT License

    Copyright (c) 2023 LobeHub

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

## Arte própria

Logo, mascote, personagens e imagens de destaque são da Mexerica e ficam fora da licença do código: veja `TRADEMARK.md`.
