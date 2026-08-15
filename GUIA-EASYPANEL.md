# Guia — Testar o `zapo-js` no EasyPanel

## Antes de tudo: o que estamos subindo

O repositório `vinikjkkj/zapo` **não é um aplicativo**, é uma **biblioteca** (`zapo-js` no npm) — a implementação do protocolo do WhatsApp Web, na mesma família do Baileys. Duas consequências práticas:

- Não existe "servidor" no repositório para o EasyPanel manter de pé. É um monorepo (Turbo) com a lib e pacotes opcionais (`packages/`). Apontar o EasyPanel direto para ele não gera um serviço rodável.
- Para **testar**, você precisa de um pequeno **app "casca"** que importe a lib, conecte, mostre o QR e reaja a mensagens. Esse app é o que vai neste pacote.

Este pacote contém a casca mínima:

| Arquivo | Papel |
|---|---|
| `index.mjs` | O app: sobe HTTP, mostra o QR numa página web, conecta ao WhatsApp e responde `ping`→`pong`. |
| `package.json` | Dependências (versões já confirmadas no npm) e script `start`. |
| `Dockerfile` | Imagem com as ferramentas de build do módulo nativo `better-sqlite3`. |
| `.dockerignore` | Evita copiar `node_modules`/sessão/`.git` para a imagem. |

A sessão é guardada em **SQLite** (arquivo em `./.auth`) — simples e sem banco externo, ideal para teste.

---

## Passo 1 — Colocar a casca num repositório GitHub seu

O EasyPanel deploya a partir de **um repositório**, então crie um repo novo (ex.: `zapo-easypanel-teste`) e envie estes 4 arquivos para a raiz dele:

```bash
cd zapo-easypanel-teste
git init
git add index.mjs package.json Dockerfile .dockerignore
git commit -m "app de teste zapo-js para easypanel"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/zapo-easypanel-teste.git
git push -u origin main
```

> Repositório **público** não precisa de token. Se for privado, configure o token do GitHub no EasyPanel (Settings) antes de selecioná-lo.

---

## Passo 2 — Criar o projeto e o serviço no EasyPanel

1. No painel, clique em **New** → dê um nome ao **projeto** (ex.: `zapo`) → **Create**.
2. Dentro do projeto, **+ Service** → escolha o tipo **App**.
3. Na aba **Source** do serviço:
   - Fonte: **GitHub**
   - Repositório: `SEU-USUARIO/zapo-easypanel-teste`
   - Branch: `main`
   - **Build Path**: `/` (a casca está na raiz)
   - **Auto Deploy**: ligado (cada `git push` redeploya).

---

## Passo 3 — Escolher o método de build

Na aba **Build**, escolha **Dockerfile** (recomendado — o `better-sqlite3` é módulo nativo, e o Dockerfile já traz `python3/make/g++` como garantia).

- Método: **Dockerfile**
- Caminho do Dockerfile: `Dockerfile` (raiz)

> Alternativa: **Nixpacks** (buildpacks, sem Dockerfile) costuma funcionar e compilar o módulo nativo sozinho. Se preferir, selecione Nixpacks e remova o Dockerfile do repo. O Dockerfile é o caminho mais previsível.

---

## Passo 4 — Volume para persistir a sessão (importante)

Sem isto, **a sessão do WhatsApp some a cada deploy/reinício** e você refaz o pareamento sempre.

Na aba **Mounts** (ou **Volumes**) do serviço:

- Tipo: **Volume**
- Nome: `zapo-auth`
- **Mount Path**: `/app/.auth`

---

## Passo 5 — Porta e domínio (para ver o QR)

O app escuta em `PORT` (3000 por padrão). Você precisa de um domínio para abrir a página do QR no navegador.

- Aba **Environment**: opcionalmente defina `PORT=3000` (o Dockerfile já usa 3000).
- Aba **Domains**: **Add Domain** → use o subdomínio sugerido pelo EasyPanel (ou um seu) → **Container Port: 3000**. O SSL é automático.

> A página do QR fica pública nesse domínio enquanto não estiver pareado. Como é um teste, tudo bem; se quiser, remova o domínio depois de parear (o bot continua rodando sem ele).

---

## Passo 6 — Deploy e pareamento

1. Clique em **Deploy** e acompanhe a aba **Logs** até ver `ouvindo na porta 3000` e depois `Novo QR gerado`.
2. Abra o **domínio** do serviço no navegador → vai aparecer o **QR Code**.
3. No celular: **WhatsApp → Aparelhos conectados → Conectar um aparelho** → escaneie.
4. Nos logs vai aparecer `Pareado com sucesso como ...` e a página passa a mostrar "conectado ✅".
5. **Teste:** de outro número, mande `ping` para o número pareado → deve responder `pong 🏓`.

---

## Observações que evitam dor de cabeça

- **Use um número de teste.** Bibliotecas não oficiais de WhatsApp Web podem levar o número a bloqueio. Não use um número importante para experimentar.
- **Persistência = volume.** Se esquecer o Passo 4, o pareamento se perde em todo redeploy.
- **Ver o QR pelos logs (plano B).** O QR também sai como string nos logs; a página web só facilita o escaneamento.
- **Escala/produção.** Para várias sessões ou uso sério, troque o SQLite por um store de banco: o EasyPanel oferece **Postgres/Redis/MySQL/Mongo** como serviço em 1 clique. Aí você usa `@zapo-js/store-redis` (com `ioredis`) ou `@zapo-js/store-postgres` (com `pg`) no lugar do SQLite, e conecta pela variável de ambiente da URL do banco.
- **Se `npm install` reclamar de versão.** As versões foram fixadas a partir do npm (zapo-js 1.7.1, store-sqlite 1.1.0, better-sqlite3 13, qrcode 1.5.4). Se algo mudar, rode localmente `npm install zapo-js@latest @zapo-js/store-sqlite@latest better-sqlite3 qrcode` e faça commit do `package.json` atualizado.
- **API da lib.** Os nomes de eventos/métodos (`auth_qr`, `auth_paired`, `client.message.send`) seguem a documentação v1.x em https://zapo.to — se você atualizar para uma versão futura com mudança de API, confira lá.
