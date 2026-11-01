#!/usr/bin/env bash
# Build and (re)deploy Cloud Lab on the VPS. Run as root from the unpacked source dir:
#   bash deploy/install.sh <tag>
# Idempotent: re-run with a new tag to upgrade. Touches only /srv/cloudlab and the cloudlab namespace
# (plus the cluster-scoped cloudlab-* RBAC objects and admission policy).
set -euo pipefail
TAG="${1:?usage: install.sh <tag>}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="localhost:5000/cloudlab/engine:${TAG}"
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
exec > >(tee -a /var/log/convobox-setup.log) 2>&1
echo "=== [cloudlab] install ${TAG} $(date -Is) ==="

install -d -o 1000 -g 1000 -m 700 /srv/cloudlab

echo "--- building ${IMAGE}"
buildctl --addr unix:///run/buildkit-cloudlab/buildkitd.sock build \
  --frontend dockerfile.v0 --local context="$SRC" --local dockerfile="$SRC" \
  --output "type=image,name=${IMAGE},push=true" --progress plain

kubectl apply -f - <<<'{"apiVersion":"v1","kind":"Namespace","metadata":{"name":"cloudlab"}}'
if ! kubectl -n cloudlab get secret cloudlab-secrets >/dev/null 2>&1; then
  echo "--- creating cloudlab-secrets (values not printed)"
  umask 077
  printf %s "$(openssl rand -base64 18)" > /root/cloudlab-admin-password # no trailing newline
  kubectl -n cloudlab create secret generic cloudlab-secrets \
    --from-literal=CLOUDLAB_MASTER_KEY="$(openssl rand -base64 32)" \
    --from-file=ADMIN_PASSWORD=/root/cloudlab-admin-password >/dev/null
  echo "admin password saved to /root/cloudlab-admin-password (root-only)"
fi

echo "--- storage scan timer"
install -m 755 "$SRC/deploy/storage/cloudlab-storage-scan" /usr/local/sbin/cloudlab-storage-scan
install -m 644 "$SRC/deploy/storage/cloudlab-storage-scan.service" "$SRC/deploy/storage/cloudlab-storage-scan.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now cloudlab-storage-scan.timer
[ -s /srv/cloudlab/storage.json ] || systemctl start --no-block cloudlab-storage-scan.service

sed "s#IMAGE_TAG#${TAG}#g" "$SRC/deploy/cloudlab.yaml" | kubectl apply -f -
kubectl -n cloudlab rollout status deploy/cloudlab-engine --timeout=180s
kubectl -n cloudlab get pods,ingress
