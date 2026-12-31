#!/bin/bash
# Deploy a built card/panel to its target repository.
# Usage: scripts/deploy.sh <climate-schedule-card|schedule-card|config-panel|status-card>

set -euo pipefail

PACKAGE="${1:?Usage: scripts/deploy.sh <climate-schedule-card|schedule-card|config-panel|status-card>}"

DEPLOY_SUBDIR=""
SKIP_VERSION_SYNC=false

case "$PACKAGE" in
  climate-schedule-card)
    echo "Climate schedule card is now part of the combined all-cards bundle."
    echo "Use: scripts/deploy.sh status-card"
    exit 0
    ;;
  schedule-card)
    echo "Schedule card is now part of the combined all-cards bundle."
    echo "Use: scripts/deploy.sh status-card"
    exit 0
    ;;
  config-panel)
    STANDALONE="../homematicip_local"
    FILENAME="homematic-config.js"
    PKG_DIR="packages/config-panel"
    DEPLOY_SUBDIR="custom_components/homematicip_local/frontend"
    SKIP_VERSION_SYNC=true
    ;;
  status-card)
    STANDALONE="../homematicip_local"
    FILENAME="homematicip-local-all-cards.js"
    PKG_DIR="packages/status-card"
    DEPLOY_SUBDIR="custom_components/homematicip_local/frontend"
    SKIP_VERSION_SYNC=true
    ;;
  *)
    echo "Error: Unknown package '$PACKAGE'"
    echo "Usage: scripts/deploy.sh <climate-schedule-card|schedule-card|config-panel|status-card>"
    exit 1
    ;;
esac

DIST="$PKG_DIR/dist/$FILENAME"

if [ ! -f "$DIST" ]; then
  echo "Build artifact not found at $DIST"
  echo "Run 'npm run build' first."
  exit 1
fi

if [ ! -d "$STANDALONE" ]; then
  echo "Standalone repo not found at $STANDALONE"
  exit 1
fi

# The integration records which commit its bundles come from, so a bundle with
# uncommitted changes is not deployed.
if [ -n "$(git status --porcelain -- packages package.json package-lock.json)" ]; then
  echo "Uncommitted changes under packages/ or in package*.json."
  echo "Commit them and build again."
  exit 1
fi

# Copy built artifact
if [ -n "$DEPLOY_SUBDIR" ]; then
  cp "$DIST" "$STANDALONE/$DEPLOY_SUBDIR/$FILENAME"
  echo "Deployed $FILENAME → $STANDALONE/$DEPLOY_SUBDIR/"
  node -e '
    const fs = require("fs");
    const crypto = require("crypto");
    const [record, artifact, filename, commit] = process.argv.slice(1);
    const sources = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, "utf8")) : {};
    const sha256 = crypto.createHash("sha256").update(fs.readFileSync(artifact)).digest("hex");
    sources[filename] = { commit, sha256 };
    fs.writeFileSync(record, JSON.stringify(sources, null, 2) + "\n");
  ' "$STANDALONE/$DEPLOY_SUBDIR/sources.json" "$DIST" "$FILENAME" "$(git rev-parse HEAD)"
else
  cp "$DIST" "$STANDALONE/$FILENAME"
  echo "Deployed $FILENAME → $STANDALONE/"
fi

# Sync version from monorepo package to standalone package.json
if [ "$SKIP_VERSION_SYNC" = false ]; then
  VERSION=$(node -p "require('./$PKG_DIR/package.json').version")
  node -e "
    const fs = require('fs');
    const pkg = JSON.parse(fs.readFileSync('$STANDALONE/package.json', 'utf8'));
    pkg.version = '$VERSION';
    fs.writeFileSync('$STANDALONE/package.json', JSON.stringify(pkg, null, 2) + '\n');
  "
  echo "Synced version → $VERSION"
  echo ""
  echo "Next steps:"
  echo "  cd $STANDALONE"
  echo "  # Update CHANGELOG.md"
  echo "  git add -A && git commit -m 'Release $VERSION'"
  echo "  git tag $VERSION && git push origin main --tags"
fi
