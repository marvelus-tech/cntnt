#!/usr/bin/env bash
# Verify App Store IPA code signature and Associated Domains entitlement.
set -euo pipefail

IPA_PATH="${1:?IPA path required}"
EXPECTED_DOMAIN="${2:-applinks:r33l.si}"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

unzip -q "$IPA_PATH" -d "$WORK_DIR"
APP_PATH="$(find "$WORK_DIR/Payload" -maxdepth 1 -name '*.app' -print -quit)"
if [[ -z "$APP_PATH" ]]; then
  echo "::error::No .app bundle inside IPA"
  exit 1
fi

echo "Verifying code signature for $(basename "$APP_PATH")"
codesign -vvv --deep --strict "$APP_PATH"

SIGN_INFO="$(codesign -d -vvv "$APP_PATH" 2>&1 || true)"
if ! grep -qE 'Authority=.*(Apple Distribution|iPhone Distribution)' <<<"$SIGN_INFO"; then
  echo "::error::Expected Apple Distribution signature; got:"
  echo "$SIGN_INFO"
  exit 1
fi

echo "Checking entitlements for $EXPECTED_DOMAIN"
ENTITLEMENTS="$(codesign -d --entitlements :- "$APP_PATH" 2>/dev/null || true)"
if ! grep -Fq "$EXPECTED_DOMAIN" <<<"$ENTITLEMENTS"; then
  echo "::error::Missing associated domain entitlement $EXPECTED_DOMAIN"
  echo "$ENTITLEMENTS"
  exit 1
fi

echo "IPA signature and entitlements OK"