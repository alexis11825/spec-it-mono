FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
RUN npx nx build ecommerce-backend --prod

FROM node:20-alpine
WORKDIR /app
ARG GATEWAY_PORT=3000
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app/package.json /app/yarn.lock ./
RUN yarn install --frozen-lockfile --production && yarn cache clean
COPY --from=builder --chown=appuser:appgroup /app/dist/apps/ecommerce-enterprise/backend/main.js ./
USER appuser
EXPOSE ${GATEWAY_PORT}
CMD ["node", "main.js"]
