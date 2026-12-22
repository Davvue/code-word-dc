FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

RUN npm run build


FROM node:24-alpine AS runner

ENV NODE_ENV=production

WORKDIR /app

COPY --from=builder /app/package.json /app/package-lock.json ./

RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist

# SQLite database lives here; mount a volume to keep it across rebuilds
ENV DB_PATH=/app/data/bot.sqlite
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME /app/data

USER node

CMD ["node", "./dist/index.js"]
