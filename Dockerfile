# JazzSocial: si costruisce l'interfaccia, poi un'immagine con solo Node e il server (nessuna dipendenza npm a runtime: SQLite è dentro Node).
# Immagine fissata con la sua impronta (amd64 e arm64): si aggiorna a mano.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY vite.config.js ./
COPY app ./app
COPY logica ./logica
RUN npm run build

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
ENV NODE_ENV=production PORT=5200 ASCOLTA=0.0.0.0 DATI=/app/dati
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY logica ./logica
COPY migrations ./migrations
COPY --from=build /app/app/dist ./app/dist
RUN mkdir -p /app/dati && chown node:node /app/dati
USER node
VOLUME /app/dati
EXPOSE 5200
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:5200/api/auth/io').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/node.mjs"]
