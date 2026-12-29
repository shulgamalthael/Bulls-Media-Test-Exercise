FROM node:24-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./

FROM base AS build
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx prisma generate && npm run build

# Has the Prisma CLI, which the API itself does not need.
FROM base AS migrate
RUN npm install --no-audit --no-fund --no-save --no-package-lock --omit=dev --prefix /prisma prisma@6.19.3
COPY prisma ./prisma
CMD ["/prisma/node_modules/.bin/prisma", "migrate", "deploy"]

FROM base AS production-deps
# npm keeps the Prisma CLI and TypeScript as optional peers of the client. The API needs neither.
RUN npm ci --omit=dev --no-audit --no-fund \
  && rm -rf node_modules/prisma node_modules/typescript node_modules/effect node_modules/fast-check \
    node_modules/@prisma/engines node_modules/@prisma/config

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl
COPY --chown=node:node package.json ./
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/dist ./dist
USER node
# Compile the code once now. On a small machine this saves much of the start time.
ENV NODE_COMPILE_CACHE=/tmp/node-compile-cache
RUN DATABASE_URL=postgresql://unused/unused node -e "require('./dist/app.module'); require('./dist/configure-app')"
EXPOSE 4000
CMD ["node", "dist/main.js"]
