#!/usr/bin/env bash
# Ship local Cloud Lab changes to the VPS. Run from the repo root on your PC (Git Bash):
#   bash deploy/update.sh            # tests, upload, rebuild engine + dashboard, rolling restart
#   bash deploy/update.sh --builder  # also re-install the isolated buildkitd (restarts it; running builds fail)
set -euo pipefail
cd "$(dirname "$0")/.."
VPS="${VPS:-root@201.18.206.78}"
TAG="v$(date +%Y%m%d-%H%M%S)"

echo "--- tests"
npm test --prefix src-engine >/dev/null && echo "engine tests pass"
npm run build --prefix src-ui >/dev/null && echo "dashboard builds"

echo "--- packaging ${TAG}"
PKG="$(mktemp -d)/cloudlab.tgz"
tar --exclude=node_modules --exclude=dist --exclude=src-engine/data --exclude=src-engine/workspaces \
    --exclude=src-engine/dev.env --exclude=Docs --exclude=.claude -czf "$PKG" .
scp -q "$PKG" "$VPS:/srv/build/cloudlab.tgz"

echo "--- installing on ${VPS}"
ssh "$VPS" "set -e
  rm -rf /srv/build/cloudlab && mkdir -p /srv/build/cloudlab && tar -xzf /srv/build/cloudlab.tgz -C /srv/build/cloudlab
  $([ "${1:-}" = --builder ] && echo 'bash /srv/build/cloudlab/deploy/builder/install-builder.sh')
  bash /srv/build/cloudlab/deploy/install.sh ${TAG} | grep -E '^(===|---|deployment|pod/|error|Error)'"
echo "Cloud Lab ${TAG} is live (shown at the bottom of the sidebar)."
