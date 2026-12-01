FROM node:22-alpine
ENV NODE_ENV=production PORT=8090
WORKDIR /srv/gateway
COPY media/auth-gateway/server.mjs ./server.mjs
USER node
EXPOSE 8090
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:8090/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
