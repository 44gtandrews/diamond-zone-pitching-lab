#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
OUT=".firebase-build"
FILES=(index.html arsenal.js arsenal.css pitch-sandbox.js pitch-sandbox.css firebase-config.js session-history.js session-ui.js trackman-session.js trackman-pdf.js upload-override-policy.js importer.js cloud.js registration-policy.js mechanical-changes.js movement-screening.js pitch-distribution.js at-home-plan.js pitch-counts.js workload-strength.js workout-builder.js directory-weekly-counts.js dz-logo.svg dz-teal-background.svg)
for file in "${FILES[@]}"; do
  if [ ! -f "$file" ]; then
    echo "Missing required app file: $file" >&2
    exit 1
  fi
done
rm -rf "$OUT"
mkdir -p "$OUT"
for file in "${FILES[@]}"; do
  cp "$file" "$OUT/$file"
done
echo "Ready: staged ${#FILES[@]} public app files in $OUT. No player data or repository files are included."
