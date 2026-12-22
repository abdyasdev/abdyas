#!/bin/sh
# Workers Builds only: clone the private content repo into content/ before the build.
# Needs the build secret CONTENT_TOKEN: a fine-grained GitHub token, read-only on abdyas-content.
# The token goes in a header passed through the environment: never in the URL (so never saved
# in content/.git/config) and never in a command argument (those show in `ps`).
set -eu
cd "$(dirname "$0")"

# Refuse before deleting anything: on your machine content/ is your own clone and may hold
# unpushed work. Workers Builds sets WORKERS_CI=1.
if [ "${WORKERS_CI:-}" != 1 ]; then
  echo "fetch-content.sh: runs only in Workers Builds. On your machine: git -C content pull" >&2
  exit 1
fi
: "${CONTENT_TOKEN:?fetch-content.sh: the build secret CONTENT_TOKEN is not set}"

auth=$(printf 'x-access-token:%s' "$CONTENT_TOKEN" | base64 | tr -d '\n')
rm -rf content
GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.extraHeader GIT_CONFIG_VALUE_0="Authorization: Basic $auth" \
  git clone --quiet --depth 1 https://github.com/abdyasdev/abdyas-content.git content
echo "content: $(git -C content log -1 --format=%h)"
