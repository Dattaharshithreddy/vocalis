# Vocalis coach server (for the Android app and the web). Build: docker build -t vocalis .  Run: docker run -p 8787:8787 --env-file .env vocalis
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx vite build && npx esbuild server/index.ts --bundle --platform=node --format=cjs --target=node20 --outfile=server.cjs

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787 VOCALIS_SYNC_DIR=/data/sync
RUN mkdir -p /data/sync && chown -R node:node /data
VOLUME /data
COPY --from=build /app/dist ./dist
COPY --from=build /app/server.cjs ./server.cjs
USER node
EXPOSE 8787
CMD ["node", "server.cjs"]
