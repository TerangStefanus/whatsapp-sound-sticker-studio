#!/bin/bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

case "$(uname -m)" in
  arm64) platform=darwin-arm64; sha=ff6e17d4874b76d272212b908cc020d6e815fba5a6c7eaaa06add725840307fd ;;
  x86_64) platform=darwin-x64; sha=977614af0504c81045e7fd85596dbca0e5f951b96681516dadafedcca8c447f7 ;;
  *) echo 'Unsupported Mac architecture.'; exit 1 ;;
esac

node_bin="$(command -v node || true)"
if [[ -z "$node_bin" ]] || ! "$node_bin" -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)' || [[ ! -r "$(dirname "$node_bin")/../lib/node_modules/npm/bin/npm-cli.js" ]]; then
  version=node-v24.22.3
  bundle="$version-$platform"
  node_bin="$PWD/.runtime/$bundle/bin/node"
  if [[ ! -x "$node_bin" ]]; then
    echo 'Setting up Node.js for Studio. This is needed once.'
    mkdir -p "$PWD/.runtime"
    scratch="$(mktemp -d "$PWD/.runtime/setup.XXXXXXXX")"
    trap 'rm -rf -- "$scratch"' EXIT
    curl --fail --silent --show-error --location --retry 2 "https://nodejs.org/dist/v24.22.3/$bundle.tar.gz" --output "$scratch/node.tar.gz"
    printf '%s  %s\n' "$sha" "$scratch/node.tar.gz" | shasum -a 256 --check
    tar -xzf "$scratch/node.tar.gz" -C "$scratch"
    mv -- "$scratch/$bundle" "$PWD/.runtime/$bundle"
    rm -rf -- "$scratch"
    trap - EXIT
  fi
fi

exec "$node_bin" "$PWD/launch.mjs" "$@"
