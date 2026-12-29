FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/web-dist ./web-dist
COPY --from=build /app/src/sdk ./src/sdk
COPY --from=build /app/src/assets ./src/assets
RUN mkdir -p /data && chown node:node /data && chmod -R a-w /app
ENV NODE_ENV=production
ENV PORT=8787
ENV PAGEWRIGHT_BIND=0.0.0.0
ENV PAGEWRIGHT_DATA_DIR=/data
ENV PAGEWRIGHT_ROOT=/app
USER node
EXPOSE 8787
CMD ["node", "dist/server/index.js"]
