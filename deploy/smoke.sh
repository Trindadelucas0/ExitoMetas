#!/usr/bin/env bash
set -euo pipefail
portal=http://127.0.0.1:3820
tv=http://127.0.0.1:3830
for attempt in {1..20}; do
    if curl -fsS "$portal/health" 2>/dev/null | grep -q '"status":"ok"'; then break; fi
    sleep 1
done
curl -fsS "$portal/health" | grep -q '"demoMode":true'
curl -fsS "$portal/admin/importacoes" | grep -qi '<!doctype html>'
curl -fsS "$tv/" | grep -qi '<!doctype html>'
[[ $(curl -s -o /dev/null -w '%{http_code}' "$portal/api/v1/dashboard") == 200 ]]
[[ $(curl -s -o /dev/null -w '%{http_code}' "$portal/api/v1/point-rules") == 200 ]]
[[ $(curl -s -o /dev/null -w '%{http_code}' "$tv/api/v1/dashboard") == 404 ]]
events=$(curl -sN --max-time 3 "$tv/api/v1/tv/events" || [[ $? == 28 ]])
grep -q '^event: snapshot' <<< "$events"
