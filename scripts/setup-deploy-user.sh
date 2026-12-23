#!/usr/bin/env bash
# Creates the account GitHub Actions deploys with. Run once on the k3s server:
#
#   sudo bash setup-deploy-user.sh "ssh-ed25519 AAAA... github-deploy"
#
# The account has no password and no sudo. Its cluster access covers only what the two
# deploy workflows do: updating the site in jhdev, and managing the one in jhcom.
# Running it again is safe, and replaces the key. It does not change the SSH server's settings.
set -euo pipefail

user=deploy
key=${1:-}
[[ $EUID -eq 0 ]] || { echo "Run this with sudo."; exit 1; }
[[ $key != *$'\n'* ]] && ssh-keygen -lf - <<<"$key" >/dev/null 2>&1 && [[ $key == ssh-* ]] \
  || { echo 'Pass one public key in quotes, like "ssh-ed25519 AAAA... github-deploy".'; exit 1; }
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml

echo "1/4 Linux user '$user'"
id "$user" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$user"
usermod --password '*' "$user" # no password can match, and key login still works
home=$(getent passwd "$user" | cut -d: -f6)
install -d -m 700 -o "$user" -g "$user" "$home/.ssh" "$home/.kube"

echo "2/4 SSH key (no terminal, no forwarding)"
install -m 600 -o "$user" -g "$user" /dev/stdin "$home/.ssh/authorized_keys" <<<"restrict $key"

echo "3/4 Cluster permissions"
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Namespace
metadata: {name: jhcom}
---
apiVersion: v1
kind: ServiceAccount
metadata: {name: github-deploy, namespace: jhcom}
automountServiceAccountToken: false
---
apiVersion: v1
kind: Secret
metadata:
  name: github-deploy-token
  namespace: jhcom
  annotations: {kubernetes.io/service-account.name: github-deploy}
type: kubernetes.io/service-account-token
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: github-deploy, namespace: jhcom}
rules:
  - apiGroups: [apps]
    resources: [deployments]
    verbs: [get, list, watch, create, patch]
  - apiGroups: [""]
    resources: [services]
    verbs: [get, create, patch]
  - apiGroups: [networking.k8s.io]
    resources: [ingresses]
    verbs: [get, create, patch]
  - apiGroups: [""]
    resources: [pods, events]
    verbs: [get, list]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: github-deploy, namespace: jhdev}
rules:
  - apiGroups: [apps]
    resources: [deployments]
    verbs: [get, list, watch, patch]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata: {name: github-deploy-namespace}
rules:
  - apiGroups: [""]
    resources: [namespaces]
    resourceNames: [jhcom]
    verbs: [get, patch]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: {name: github-deploy, namespace: jhcom}
subjects: [{kind: ServiceAccount, name: github-deploy, namespace: jhcom}]
roleRef: {apiGroup: rbac.authorization.k8s.io, kind: Role, name: github-deploy}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: {name: github-deploy, namespace: jhdev}
subjects: [{kind: ServiceAccount, name: github-deploy, namespace: jhcom}]
roleRef: {apiGroup: rbac.authorization.k8s.io, kind: Role, name: github-deploy}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata: {name: github-deploy-namespace}
subjects: [{kind: ServiceAccount, name: github-deploy, namespace: jhcom}]
roleRef: {apiGroup: rbac.authorization.k8s.io, kind: ClusterRole, name: github-deploy-namespace}
YAML
for _ in $(seq 20); do
  token=$(kubectl -n jhcom get secret github-deploy-token -o 'jsonpath={.data.token}')
  [[ -n $token ]] && break
  sleep 0.5
done
[[ -n $token ]] || { echo "The cluster did not issue a token."; exit 1; }
ca=$(kubectl -n jhcom get secret github-deploy-token -o 'jsonpath={.data.ca\.crt}')
server=$(kubectl config view --raw --minify -o 'jsonpath={.clusters[0].cluster.server}')
install -m 600 -o "$user" -g "$user" /dev/stdin "$home/.kube/config" <<CONFIG
apiVersion: v1
kind: Config
current-context: deploy
clusters: [{name: k3s, cluster: {server: "$server", certificate-authority-data: "$ca"}}]
users: [{name: deploy, user: {token: "$(base64 -d <<<"$token")"}}]
contexts: [{name: deploy, context: {cluster: k3s, user: deploy, namespace: jhcom}}]
CONFIG

echo "4/4 Checks"
can() { runuser -u "$user" -- env KUBECONFIG="$home/.kube/config" kubectl auth can-i "$@" 2>/dev/null || true; }
expect() { local want=$1 got; shift; got=$(can "$@"); [[ $got == "$want" ]] && echo "  ok    $* = $got" || { echo "  WRONG $* = ${got:-no answer}, expected $want"; bad=1; }; }
bad=0
expect yes patch deployments -n jhdev
expect yes create deployments -n jhcom
expect yes create ingresses -n jhcom
expect no get secrets -n jhcom
expect no delete deployments -n jhdev
expect no get pods -n kube-system
sshd=$(command -v sshd || echo /usr/sbin/sshd)
if "$sshd" -T 2>/dev/null | grep -Ei '^(allowusers|allowgroups|denyusers|denygroups) '; then
  echo "  NOTE  SSH limits who may log in (above). '$user' must be allowed there too."
fi
[[ $bad -eq 0 ]] && echo "Done. Set the GitHub secret K3S_SERVER_USER to: $user"
exit $bad
