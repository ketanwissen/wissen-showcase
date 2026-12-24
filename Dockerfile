# WISSEN Showcase - frontend-only demo site. Built by the marketplace CI: tests run in the first stage (the build
# fails if they fail), the runtime stage has no npm, no dependencies and runs as a non-root user.
FROM node:22.23.5-alpine3.24 AS test
WORKDIR /app
COPY package.json server.mjs ./
COPY public ./public
COPY test ./test
RUN node --test test/server.test.mjs

FROM node:22.23.5-alpine3.24
ARG GIT_REVISION=unknown
ENV NODE_ENV=production PORT=8080 GIT_REVISION=${GIT_REVISION} APP_VERSION=1.0.0
WORKDIR /app
# no npm/yarn/corepack at runtime (not needed, and the source of most scanner findings); latest OS fixes
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && apk upgrade --no-cache
COPY --from=test /app/server.mjs ./
COPY --from=test /app/public ./public
# numeric (= the image's "node" user): Kubernetes runAsNonRoot can only verify a NUMERIC user, a name is refused
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O - http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
