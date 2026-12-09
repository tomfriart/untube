#!/bin/sh
# Renders the PWA icons into ../public. Needs ffmpeg built with librsvg,
# for example the UnTube image itself:
#   docker run --rm -v "$PWD/..:/f" -w /f/icons untube sh render.sh
set -e
for size in 192 512; do
  ffmpeg -hide_banner -loglevel error -y -width $size -height $size -i icon.svg -frames:v 1 ../public/icon-$size.png
  ffmpeg -hide_banner -loglevel error -y -width $size -height $size -i icon-maskable.svg -frames:v 1 ../public/icon-maskable-$size.png
done
