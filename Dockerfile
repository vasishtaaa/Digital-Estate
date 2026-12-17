FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir .digitalestate && chown node:node /app .digitalestate
COPY package.json package-lock.json ./
USER node
RUN npm ci --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node . .
EXPOSE 3000
CMD ["node", "--import", "./scripts/evaluate.mjs", "node_modules/next/dist/bin/next", "dev", "--hostname", "0.0.0.0"]
