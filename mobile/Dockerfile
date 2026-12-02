FROM node:20-bookworm-slim

WORKDIR /app

COPY mobile/package.json mobile/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY mobile/ .

ARG EXPO_PUBLIC_API_URL=http://127.0.0.1:8000
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL

EXPOSE 8081 19000 19001 19002

# Metro must listen on all interfaces for phone + QR on LAN.
CMD ["npm", "start", "--", "--host", "lan"]