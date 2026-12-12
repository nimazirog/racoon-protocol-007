FROM node:22-alpine
RUN apk add --no-cache su-exec
WORKDIR /app
COPY --chown=node:node . .
ENV PORT=3000
EXPOSE 3000

# A runtime volume replaces the image directory. Set its owner before starting Node.
CMD ["sh", "-ec", "mkdir -p /data && chown node:node /data && exec su-exec node:node node server.js"]
