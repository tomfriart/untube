#!/bin/sh
# Keep yt-dlp current: YouTube changes its player regularly and stale
# extractors are the main cause of 403/429 failures. The image ships a
# tested version; this only moves forward if PyPI is reachable.
set -e

# PUID/PGID are passed to setpriv by supervisord. Normalize them here so a
# direct `docker run` without the environment still works.
PUID="${PUID:-0}"
PGID="${PGID:-0}"
case "$PUID" in ''|*[!0-9]*) PUID=0 ;; esac
case "$PGID" in ''|*[!0-9]*) PGID=0 ;; esac
export PUID PGID

# Keep user-installed Python packages (including yt-dlp updates) in the data
# volume so the app can update itself without writing to root-owned site-packages.
APP_HOME=/app/data/home
mkdir -p "$APP_HOME"
if [ "$PUID" != "0" ] || [ "$PGID" != "0" ]; then
    chown "$PUID:$PGID" "$APP_HOME" 2>/dev/null || true
fi

run_as_app() {
    if [ "$PUID" != "0" ] || [ "$PGID" != "0" ]; then
        setpriv --reuid="$PUID" --regid="$PGID" --clear-groups env HOME="$APP_HOME" "$@"
    else
        env HOME="$APP_HOME" "$@"
    fi
}

# The graphics card (/dev/dri) belongs to a group of the server, such as "render" or
# "video". The app keeps none of root's groups, so it gets the ones it needs for that.
CARD_GROUPS=
for card in /dev/dri/renderD*; do
    [ -e "$card" ] || continue
    owner=$(stat -c %g "$card")
    case ",$CARD_GROUPS," in *",$owner,"*) continue ;; esac
    if [ "$owner" != 0 ]; then CARD_GROUPS="${CARD_GROUPS:+$CARD_GROUPS,}$owner"; fi
done
if [ -n "$CARD_GROUPS" ]; then APP_GROUPS="--groups=$CARD_GROUPS"; else APP_GROUPS=--clear-groups; fi
export APP_GROUPS

# Upload limit (database restore, subtitle and Takeout uploads). Flask reads
# the same variable, so both layers agree.
MAX_UPLOAD_MB="${UNTube_MAX_UPLOAD_MB:-50}"
case "$MAX_UPLOAD_MB" in ''|*[!0-9]*) MAX_UPLOAD_MB=50 ;; esac
printf 'client_max_body_size %sm;\n' "$MAX_UPLOAD_MB" > /etc/nginx/upload.conf

# Optional nginx HTTP Basic Auth. Leave both variables empty to disable.
AUTH_CONF=/etc/nginx/auth.conf
: > "$AUTH_CONF"
if [ -n "${UNTube_WEB_USER:-}" ] && [ -n "${UNTube_WEB_PASSWORD:-}" ]; then
    HASH=$(printf '%s' "$UNTube_WEB_PASSWORD" | openssl passwd -apr1 -stdin)
    printf '%s:%s\n' "$UNTube_WEB_USER" "$HASH" > /etc/nginx/.htpasswd
    # nginx workers run as www-data; the password file must be readable by them.
    chown root:www-data /etc/nginx/.htpasswd 2>/dev/null || true
    chmod 640 /etc/nginx/.htpasswd
    printf 'auth_basic "UnTube";\nauth_basic_user_file /etc/nginx/.htpasswd;\n' > "$AUTH_CONF"
    echo "[entrypoint] HTTP Basic Auth enabled for user ${UNTube_WEB_USER}"
else
    echo "[entrypoint] HTTP Basic Auth disabled (set UNTube_WEB_USER and UNTube_WEB_PASSWORD to enable)"
fi

if [ -n "${UNTube_YTDLP_VERSION:-}" ]; then
    echo "[entrypoint] Installing pinned yt-dlp ${UNTube_YTDLP_VERSION}..."
    if run_as_app timeout 180 pip install --user --no-cache-dir --disable-pip-version-check \
        --timeout 20 --retries 1 "yt-dlp[default]==${UNTube_YTDLP_VERSION}"; then
        echo "[entrypoint] yt-dlp pinned: $(run_as_app python -c 'import importlib.metadata; print(importlib.metadata.version("yt-dlp"))' 2>/dev/null || echo unknown)"
    else
        echo "[entrypoint] Pinned yt-dlp install failed; using the bundled version"
    fi
elif [ "${UNTube_YTDLP_AUTOUPDATE:-1}" = "1" ]; then
    echo "[entrypoint] Checking for a newer yt-dlp..."
    if run_as_app timeout 180 pip install --user --no-cache-dir --disable-pip-version-check \
        --timeout 20 --retries 1 -U 'yt-dlp[default]'; then
        echo "[entrypoint] yt-dlp ready: $(run_as_app python -c 'import importlib.metadata; print(importlib.metadata.version("yt-dlp"))' 2>/dev/null || echo unknown)"
    else
        echo "[entrypoint] yt-dlp update failed/unreachable; using the bundled version"
    fi
fi

# A folder of the server for what is converted while it plays: only the part of UnTube in it.
if [ -d /transcode ]; then mkdir -p /transcode/untube-pieces || true; fi
mkdir -p /app/data/backups /app/data/storyboards /app/data/thumbcache
if [ "$PUID" != "0" ] || [ "$PGID" != "0" ]; then
    echo "[entrypoint] Preparing ownership for ${PUID}:${PGID}"
    chown "$PUID:$PGID" /app/data /app/downloads 2>/dev/null || true
    chown "$PUID:$PGID" /app/data/db.sqlite* 2>/dev/null || true
    chown "$PUID:$PGID" /transcode/untube-pieces 2>/dev/null || true
    chown -R "$PUID:$PGID" /app/data/backups /app/data/storyboards \
        /app/data/thumbcache /app/data/home 2>/dev/null || true
    # Repair the few files left behind by older root-run releases without
    # unnecessary chown calls on the rest of the library.
    find /app/downloads -xdev \( ! -user "$PUID" -o ! -group "$PGID" \) \
        -exec chown "$PUID:$PGID" {} + 2>/dev/null || true
fi
# What nginx writes about every request would grow for as long as the container is there: a monitor or a tunnel asks every few seconds. Once it is large it begins anew, and the one before is kept.
while sleep 3600; do
    find /var/log/nginx -name '*.log' -size +20M -exec mv {} {}.1 \; -exec nginx -s reopen \; 2>/dev/null || true
done &

exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
