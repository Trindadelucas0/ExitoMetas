#!/usr/bin/env bash
# Primeira instalação. Executar como root, a partir do diretório deploy.
set -euo pipefail
base=/opt/exito-metas
account=exito-metas
test ! -e "$base"
! id "$account" >/dev/null 2>&1
for port in 3820 3830 3920 55432; do
    [[ -z $(ss -H -lnt "sport = :$port") ]] || { echo "Porta ocupada: $port"; exit 1; }
done
useradd --system --user-group --home-dir "$base" --shell /bin/bash "$account"
install -d -o "$account" -g "$account" -m 0755 "$base" "$base/releases"
runuser -u "$account" -- git clone --branch main https://github.com/Trindadelucas0/ExitoMetas.git "$base/source"
install -m 0755 release.sh "$base/deploy-release"
install -m 0755 poll-ci.sh "$base/poll-ci"
install -m 0755 smoke.sh "$base/smoke.sh"
install -m 0644 ecosystem.config.cjs "$base/ecosystem.config.cjs"
install -m 0644 pm2-exito-metas.service /etc/systemd/system/pm2-exito-metas.service
install -m 0644 exito-metas-deploy.service exito-metas-deploy.timer /etc/systemd/system/

umask 077
db_admin=$(openssl rand -hex 32)
db_owner=$(openssl rand -hex 32)
db_app=$(openssl rand -hex 32)
tv_token=$(openssl rand -hex 32)
printf 'POSTGRES_PASSWORD=%s\n' "$db_admin" > "$base/postgres.env"
docker run -d --name exito-metas-pg --restart unless-stopped \
    --publish 127.0.0.1:55432:5432 --volume exito-metas-pg:/var/lib/postgresql \
    --env-file "$base/postgres.env" postgres:18
for attempt in {1..30}; do
    if docker exec exito-metas-pg pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
    sleep 1
done
docker exec -i exito-metas-pg psql -U postgres -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE exito_owner LOGIN PASSWORD '$db_owner';
CREATE ROLE exito_app LOGIN PASSWORD '$db_app';
CREATE DATABASE exito_metas OWNER exito_owner;
\connect exito_metas
REVOKE ALL ON DATABASE exito_metas FROM PUBLIC;
GRANT CONNECT ON DATABASE exito_metas TO exito_app;
GRANT USAGE ON SCHEMA public TO exito_app;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE companies OWNER TO exito_owner;
INSERT INTO companies (name, slug) VALUES ('Êxito', 'exito');
SQL
company_id=$(docker exec exito-metas-pg psql -U postgres -d exito_metas -Atc "SELECT id FROM companies WHERE slug='exito'")
printf '%s\n' NODE_ENV=production HOST=127.0.0.1 PORT=3920 DEMO_MODE=false \
    APP_ORIGIN=http://127.0.0.1:3820 TV_ORIGIN=http://127.0.0.1:3830 \
    "DATABASE_URL=postgres://exito_app:$db_app@127.0.0.1:55432/exito_metas" \
    "SESSION_SECRET=$(openssl rand -hex 32)" "TV_COMPANY_ID=$company_id" "TV_DEVICE_TOKEN=$tv_token" > "$base/runtime.env"
printf 'DATABASE_URL=postgres://exito_owner:%s@127.0.0.1:55432/exito_metas\n' "$db_owner" > "$base/migrate.env"
chown root:"$account" "$base/runtime.env" "$base/migrate.env"
chmod 0640 "$base/runtime.env" "$base/migrate.env"

printf 'proxy_set_header Authorization "Bearer %s";\n' "$tv_token" > /etc/nginx/exito-metas-tv-token.conf
install -m 0644 exito-metas.nginx.conf /etc/nginx/conf.d/exito-metas.conf
nginx -t
systemctl reload nginx
systemctl daemon-reload
systemctl enable pm2-exito-metas.service
systemctl enable --now exito-metas-deploy.timer
