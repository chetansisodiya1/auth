#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${DOCKER_HOST:-}" && -S "$HOME/.docker/run/docker.sock" && ! -S /var/run/docker.sock ]]; then
  export DOCKER_HOST="unix://$HOME/.docker/run/docker.sock"
  export TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock
fi
(cd server && ./mvnw -B -ntp verify)
(cd frontend && npm run check)
if [[ "${1:-}" == "--live" ]]; then
  (cd frontend && npm run test:live)
fi
