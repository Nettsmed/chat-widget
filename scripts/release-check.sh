#!/usr/bin/env bash
# Usage: scripts/release-check.sh <package-name> <version>
# Prints "already published" and exits 0 when name@version is on the npm registry,
# prints "not published" and exits 0 when the registry answers 404, exits 1 on any
# other error (network, auth) so a flaky lookup never turns into a publish.
# When GITHUB_OUTPUT is set it also writes `published=true|false`.
set -uo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <package-name> <version>" >&2
  exit 2
fi
NAME="$1"
VERSION="$2"

emit() {
  [ -n "${GITHUB_OUTPUT:-}" ] && echo "published=$1" >> "$GITHUB_OUTPUT"
  return 0
}

ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT

# The version comes from stdout only; stderr (npm warnings, errors) is kept apart.
if OUT="$(npm view "${NAME}@${VERSION}" version 2>"$ERR")"; then
  if [ "$OUT" = "$VERSION" ]; then
    echo "already published: ${NAME}@${VERSION}"
    emit true
    exit 0
  fi
  # npm view exits 0 with empty output when no version matches
  if [ -z "$OUT" ]; then
    echo "not published: ${NAME}@${VERSION}"
    emit false
    exit 0
  fi
  echo "unexpected npm view output: $OUT" >&2
  exit 1
fi

if grep -q "E404" "$ERR"; then
  echo "not published: ${NAME}@${VERSION}"
  emit false
  exit 0
fi
echo "npm view failed: $(cat "$ERR")" >&2
exit 1
