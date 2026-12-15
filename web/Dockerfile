FROM nginx:1.27-alpine

# Copy custom non-root nginx config (listens on unprivileged port 8080)
COPY nginx.conf /etc/nginx/nginx.conf

# Copy Omar's FACE static frontend
COPY face/ /usr/share/nginx/html/

# Ensure non-root nginx user owns static files and can write temp files in /tmp
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/log/nginx

USER nginx

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
