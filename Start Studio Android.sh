#!/usr/bin/env bash
set -euo pipefail

if ! command -v termux-open-url >/dev/null; then
  printf '%s\n' 'Open this launcher in Termux on Android.' >&2
  exit 1
fi

umask 077
cd -- "$(dirname -- "$0")"

if ! command -v node >/dev/null || ! command -v npm >/dev/null ||
   ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
  printf '%s\n' 'Updating Termux packages before installing Studio dependencies.'
  pkg upgrade
  pkg install nodejs-lts npm ffmpeg
fi

if ! ffmpeg -version >/dev/null || ! ffprobe -version >/dev/null; then
  printf '%s\n' 'FFmpeg could not start. Run pkg upgrade in Termux, then run this launcher again.' >&2
  exit 1
fi

if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)'; then
  printf '%s\n' 'Studio needs Node.js 24 or newer. Update the Node.js package in Termux.' >&2
  exit 1
fi

exec node "$PWD/launch.mjs" --android "$@"
