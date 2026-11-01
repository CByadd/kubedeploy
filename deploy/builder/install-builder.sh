#!/usr/bin/env bash
# Install Cloud Lab's isolated buildkitd (run as root on the VPS). Leaves ConvoBox's buildkit.service untouched.
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
exec > >(tee -a /var/log/convobox-setup.log) 2>&1
echo "=== [cloudlab] install isolated builder $(date -Is) ==="
install -D -m 644 "$D/buildkitd.toml" /etc/buildkit-cloudlab/buildkitd.toml
install -D -m 755 "$D/cloudlab-build-fw" /usr/local/sbin/cloudlab-build-fw
install -D -m 644 "$D/buildkit-cloudlab.service" /etc/systemd/system/buildkit-cloudlab.service
systemctl daemon-reload
systemctl enable --now buildkit-cloudlab
systemctl restart buildkit-cloudlab # pick up config changes on re-runs
for i in $(seq 30); do [ -S /run/buildkit-cloudlab/buildkitd.sock ] && break; sleep 1; done
buildctl --addr unix:///run/buildkit-cloudlab/buildkitd.sock debug workers -v | grep -E 'network'
systemctl is-active buildkit buildkit-cloudlab
