FROM node:20-bookworm-slim AS build

WORKDIR /app
COPY admin-web/package.json admin-web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY admin-web/ .
ARG VITE_API_URL=http://127.0.0.1:8000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY docker/nginx-admin.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
RUN sed -i 's|<head>|<head><script src="/runtime-config.js"></script>|' /usr/share/nginx/html/index.html
COPY docker/admin-docker-entrypoint.sh /admin-docker-entrypoint.sh
RUN sed -i 's/\r$//' /admin-docker-entrypoint.sh && chmod +x /admin-docker-entrypoint.sh
EXPOSE 80
ENTRYPOINT ["/admin-docker-entrypoint.sh"]