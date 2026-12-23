#!/bin/sh
# Turns the SVG icons into PNGs. Needs ffmpeg with librsvg, such as UnTube's image:
#   docker run --rm -v "$PWD/web:/web" -w /web/icons untube sh render.sh
set -e
png() { ffmpeg -hide_banner -loglevel error -y -width "$2" -height "$2" -i "$1" -frames:v 1 -update 1 "../public/$3"; }
for size in 192 512; do png ../public/icon.svg $size icon-$size.png; png icon-maskable.svg $size icon-maskable-$size.png; done
png icon-maskable.svg 180 apple-touch-icon.png
