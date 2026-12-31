# Stage 1: Build the interface. The output is static files, so it is built once
# on the build machine's own platform, even for a multi-platform image.
# Base images are pinned to a major/minor line, not a patch release, so every
# rebuild picks up the base image's latest security fixes.
FROM --platform=$BUILDPLATFORM node:22-alpine AS frontend-build
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ .
RUN npm run build

# Stage 2: Combined runtime (Debian 13 "trixie")
FROM python:3.13-slim-trixie

# Base images trail Debian's security fixes by days or weeks, so apply them here.
# The drivers let ffmpeg convert films with a graphics card of Intel or AMD. What NVIDIA needs comes from the server.
# The driver for Intel is the one of non-free: the free one turns HDR into black.
RUN sed -i 's/^Components: main$/Components: main non-free/' /etc/apt/sources.list.d/debian.sources \
    && apt-get update && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends \
    ffmpeg curl unzip nginx supervisor openssl util-linux mesa-va-drivers \
    $([ "$(dpkg --print-architecture)" = amd64 ] && echo intel-media-va-driver-non-free) \
    && rm -rf /var/lib/apt/lists/*

# Install a pinned Deno (required by yt-dlp for YouTube JS challenge solving).
ARG DENO_VERSION=v2.9.9
RUN curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh -s "${DENO_VERSION}"
ENV DENO_DIR=/tmp/deno \
    DENO_NO_UPDATE_CHECK=1

# Only for a container that was given a card of NVIDIA. Without "video" it could not make any.
ENV NVIDIA_VISIBLE_DEVICES=all \
    NVIDIA_DRIVER_CAPABILITIES=video,compute,utility

WORKDIR /app

COPY backend/requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY backend/ .

RUN mkdir -p /app/data /app/downloads /app/data/backups

COPY --from=frontend-build /app/dist /usr/share/nginx/html

# One worker per core, each with 32 threads, passes the 2048 threads that Unraid
# gives a container on a server with many cores. Four are plenty.
RUN rm -f /etc/nginx/sites-enabled/default \
    && sed -i -e 's/^worker_processes .*/worker_processes 4;/' -e '/^worker_cpu_affinity /d' /etc/nginx/nginx.conf \
    && grep -qx 'worker_processes 4;' /etc/nginx/nginx.conf \
    && printf "client_max_body_size 50m;\n" > /etc/nginx/upload.conf \
    && : > /etc/nginx/auth.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-security-headers.conf /etc/nginx/security-headers.conf

COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD curl -fsS http://127.0.0.1/healthz >/dev/null || exit 1

CMD ["/usr/local/bin/docker-entrypoint.sh"]
