#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
base=/opt/exito-metas
sha=$(git -C "$base/source" ls-remote origin refs/heads/main | cut -f1)
[[ $sha =~ ^[a-f0-9]{40}$ ]]
current=$(readlink "$base/current" || true)
[[ $current != "$base/releases/$sha."* ]] || exit 0

url=https://api.github.com/repos/Trindadelucas0/ExitoMetas/actions/workflows/deploy.yml/runs
status=$(curl -fsS --max-time 20 "$url?branch=main&head_sha=$sha&per_page=10" | node -e '
  const runs = JSON.parse(require("node:fs").readFileSync(0, "utf8")).workflow_runs;
  const latest = runs.find(run => ["push", "workflow_dispatch"].includes(run.event) &&
    run.head_repository?.full_name === "Trindadelucas0/ExitoMetas" &&
    run.head_branch === "main" && run.head_sha === process.argv[1]);
  process.stdout.write(latest?.conclusion ?? "pending");
' "$sha")
if [[ $status != success ]]; then
    printf 'Aguardando validação de %s (%s)\n' "$sha" "$status"
    exit 0
fi
exec "$base/deploy-release" "$sha"
