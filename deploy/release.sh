#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
base=/opt/exito-metas
export PM2_HOME="$base/.pm2"
export NODE_ENV=production
umask 022
exec 9>"$base/deploy.lock"
flock -w 60 9

sha=${1:-}
[[ $sha =~ ^[a-f0-9]{40}$ ]] || exit 2
git -C "$base/source" fetch --quiet origin main
[[ $(git -C "$base/source" rev-parse FETCH_HEAD) == "$sha" ]] || exit 3
release=$(mktemp -d "$base/releases/$sha.XXXXXX")
chmod 755 "$release"
git -C "$base/source" archive "$sha" | tar -xf - -C "$release"
cd "$release"
npm ci --include=dev --no-audit --no-fund
npm run build

switch_release() {
    ln -sfn "$1" "$base/.next"
    mv -Tf "$base/.next" "$base/current"
}

previous=$(readlink "$base/current" || true)
(
    set -a
    source "$base/runtime.env"
    source "$base/migrate.env"
    set +a
    npm run db:migrate
    node --input-type=module -e 'import pg from "pg"; const db = new pg.Client({connectionString: process.env.DATABASE_URL}); await db.connect(); await db.query("GRANT SELECT ON users TO exito_app; GRANT SELECT, INSERT ON sessions TO exito_app; GRANT UPDATE (revoked_at) ON sessions TO exito_app; GRANT SELECT, INSERT, UPDATE ON productivity_state TO exito_app"); await db.end();'
)
switch_release "$release"
if pm2 startOrRestart "$base/ecosystem.config.cjs" && "$base/smoke.sh"; then
    pm2 save
    printf 'Implantado %s\n' "$sha"
else
    if [[ -n $previous ]]; then
        switch_release "$previous"
        pm2 startOrRestart "$base/ecosystem.config.cjs"
        "$base/smoke.sh"
    else
        pm2 delete exito-metas-api || true
        unlink "$base/current"
    fi
    exit 1
fi
