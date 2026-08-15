FROM node:22-bookworm-slim

# Ferramentas de build: o better-sqlite3 é um módulo nativo. Normalmente ele
# baixa um binário pré-compilado, mas se não houver para esta versão do Node,
# ele compila do zero — e aí precisa de python3/make/g++.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Instala dependências primeiro (melhor cache de camadas)
COPY package.json ./
RUN npm install --omit=dev

# Código da aplicação
COPY index.mjs ./

# Pasta onde a sessão do WhatsApp é gravada.
# >>> No EasyPanel, monte um VOLUME apontando para /app/.auth <<<
# Sem isso, cada novo deploy zera a sessão e você refaz o pareamento.
RUN mkdir -p /app/.auth

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "index.mjs"]
