ARG SERVICE_NAME
FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
ARG SERVICE_NAME
RUN npx nx build ${SERVICE_NAME} --prod

FROM node:24-alpine
WORKDIR /app
ARG SERVICE_NAME
ARG SERVICE_PORT=3000
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app/package.json /app/yarn.lock ./
RUN yarn install --frozen-lockfile --production && yarn cache clean
COPY --from=builder --chown=appuser:appgroup /app/dist/apps/ecommerce-enterprise/backend/services/${SERVICE_NAME}/main.js ./
USER appuser
EXPOSE ${SERVICE_PORT}
CMD ["node", "main.js"]
