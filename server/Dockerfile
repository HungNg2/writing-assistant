# Build from the repository root: docker build -f server/Dockerfile -t writing-assistant .
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY addon/package.json addon/
RUN npm ci --omit=dev --ignore-scripts -w shared -w server
COPY shared/src shared/src
COPY server/src server/src
USER node
CMD ["node", "server/src/main.ts"]
