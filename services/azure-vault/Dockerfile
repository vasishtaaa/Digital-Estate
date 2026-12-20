FROM node:24-bookworm-slim
WORKDIR /app/services/azure-vault
COPY services/azure-vault/package*.json ./
RUN npm ci --ignore-scripts --omit=dev --no-audit --no-fund
COPY services/azure-vault/*.mjs ./
COPY src/lib/security/vault-envelope.ts /app/src/lib/security/
COPY scripts/vault-release-validation.mjs /app/scripts/
RUN node --test service.test.mjs
USER node
EXPOSE 8787
CMD ["node", "server.mjs"]
