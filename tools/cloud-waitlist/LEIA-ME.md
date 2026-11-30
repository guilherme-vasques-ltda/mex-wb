# Lista de espera da Mexerica Cloud (rascunho, desligada)

As páginas ficam em `site/cloud/`, `site/pt/cloud/` e `site/es/cloud/`, com `assets/cloud.css` e `assets/cloud-waitlist.js`. Este texto fica em `tools/`, que não é publicado.

## Estado atual

- As páginas têm `noindex,nofollow`, não estão no menu, no rodapé, no `sitemap.xml`, no `llms.txt` nem no `robots.txt`, e nenhuma página existente aponta para elas. O `tools/check.mjs` confere tudo isso.
- O formulário vem desligado no próprio HTML: campos e botão desativados, botão "Em breve", sem `action`. O JS só age se `ENDPOINT` (primeira linha de `assets/cloud-waitlist.js`) estiver preenchido; vazio, ele não faz nada e nenhuma requisição sai.
- As páginas não carregam `site.js` (que injeta o Google Tag Manager) nem o Himetrica: o único script é o próprio `cloud-waitlist.js`.
- Ligado, o envio é um `fetch` POST JSON `{ email, lang, consent: true }` para `ENDPOINT`, sem cookies (`credentials: "omit"`), com tempo limite de 10 s. Qualquer resposta 2xx mostra o sucesso; o resto mostra o erro.
- A API que recebe a lista não vive neste repositório. Esta página só envia para a URL configurada em `ENDPOINT`; não há rota nem endpoint novo aqui.
- A CSP do Worker (`worker/index.js`) não mudou: hoje `connect-src` não aceita outra origem, e `ENDPOINT` só aceita caminho da mesma origem (o `tools/check.mjs` confere). Se a API ficar em outra origem, a ativação precisa acrescentar só esse host em `connect-src` e ajustar essa checagem, em PR próprio.

## Avaliação do Clerk (documentação de 23/11/2026)

O que a lista do Clerk exige:

- Modo de acesso da instância em `waitlist` (`sign_up_mode`), para o componente `<Waitlist />` ou `clerk.waitlist.join({ emailAddress })` no navegador, com a chave publicável; ou
- a Backend API `POST /v1/waitlist_entries` (`emailAddress`, `notify`), só em servidor, com a chave secreta.

O que ela guarda: e-mail, status (`pending` ou `invited`), datas e o convite. Não há campo para idioma, origem nem consentimento. Dá para usar só o e-mail.

Por que não serve bem para a Cloud: a lista é única por instância e o site já a usa para o acesso ao app. Quem pedisse a Cloud cairia na mesma lista, sem como separar. "Convidar" manda o convite de cadastro do app, não um aviso da Cloud, e o e-mail de confirmação é o mesmo modelo para todos. Também exigiria carregar o script do Clerk na página. Nenhuma configuração do Clerk foi lida nem alterada.

## Recomendação

Uma API própria e mínima, em outro serviço, que grava só e-mail, idioma e a data do consentimento, com confirmação por e-mail, limite de requisições e desafio anti-robô. Sem script de terceiro na página e sem cookie. O Clerk só vale se o dono aceitar uma lista misturada com a do app e sem idioma nem prova de consentimento.

## Passos de ativação (cada um precisa de autorização do dono)

1. Colocar a API no ar e confirmar a URL que a página deve usar.
2. Colar as três seções de `politica-lista-de-espera.md` nas políticas de privacidade (`privacy`, `privacidade`, `es/privacy`) e ajustar a data de "Última atualização".
3. Preencher `ENDPOINT` em `assets/cloud-waitlist.js` e, se a URL for de outra origem, o `connect-src` e a checagem do `tools/check.mjs`.
4. Se a API exigir confirmação por e-mail, trocar a mensagem de sucesso (hoje diz que o e-mail já está na lista) para pedir que a pessoa confirme pelo e-mail.
5. Só então decidir se a página sai do modo oculto (remover `noindex`, menu, sitemap, `llms.txt`, e atualizar "Sobre", que hoje diz que a Mexerica não é um serviço hospedado). Isso é decisão separada.
