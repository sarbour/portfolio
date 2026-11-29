#!/bin/sh
# Encodes an edited take into the files the page serves: MP4 (H.264), WebM (VP9) and the WebP poster.
# Usage: sh encode.sh <take folder> <output path without extension>
#   sh encode.sh nav-light public/video/walkthrough-light
set -e
take=$1
out=$2
# The first frame of the held ending, and the last frame (edit.py holds the opening frame for 0.25 s).
set -- $(python3 -c "import json,math; t=json.load(open('$take/timeline.json')); print(math.ceil((t['total']-0.25)*30), t['frames']-1)")
held=$1
last=$2
# A keyframe at each end of the loop, coded alike, so it loops without the picture sharpening.
ffmpeg -loglevel error -y -i "$take/master.mkv" -force_key_frames "expr:eq(n,0)+eq(n,$held)" \
  -c:v libx264 -preset veryslow -tune animation -crf 35 \
  -x264-params "keyint=700:min-keyint=30:zones=0,0,q=22/$held,$last,q=22" \
  -pix_fmt yuv420p -profile:v high -movflags +faststart -an "$out.mp4"
ffmpeg -loglevel error -y -i "$take/master.mkv" -force_key_frames "expr:eq(n,0)+eq(n,$held)" \
  -c:v libvpx-vp9 -b:v 0 -crf 53 -row-mt 1 -deadline good -cpu-used 1 -g 700 -tile-columns 2 \
  -pix_fmt yuv420p -an "$out.webm"
cp "$take/poster.webp" "$out.webp"
ls -l "$out".*
