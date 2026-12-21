#!/usr/bin/env bash
# Tests scripts/release-check.sh against a fake `npm` first on PATH.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
BIN="$(mktemp -d)"
trap 'rm -rf "$BIN"' EXIT
cat > "$BIN/npm" <<'FAKE'
#!/usr/bin/env bash
case "$FAKE_CASE" in
  warn) echo 'npm warn Unknown user config "always-auth"' >&2; echo "1.0.0" ;;
  e404) echo "npm error code E404" >&2; exit 1 ;;
  e500) echo "npm error code E500" >&2; exit 1 ;;
  other) echo "2.0.0" ;;
esac
FAKE
chmod +x "$BIN/npm"

FAIL=0
run() { # case expected-exit expected-text
  local out code
  out="$(FAKE_CASE="$1" PATH="$BIN:$PATH" bash "$HERE/release-check.sh" pkg 1.0.0 2>&1)"; code=$?
  if [ "$code" = "$2" ] && echo "$out" | grep -q "$3"; then
    echo "ok   $1"
  else
    echo "FAIL $1 (exit $code): $out"; FAIL=1
  fi
}
run warn 0 "already published"
run e404 0 "not published"
run e500 1 "npm view failed"
run other 1 "unexpected npm view output"
exit "$FAIL"
