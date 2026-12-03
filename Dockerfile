# FiaMe: imagen única (frontend compilado + API Node.js)
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache tzdata
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
COPY --from=frontend /app/frontend/dist /app/frontend/dist
ENV NODE_ENV=production PORT=4000 TZ=America/Lima
EXPOSE 4000
CMD ["sh", "-c", "node db/init.js && node src/server.js"]
