#!/bin/sh
# Deploy feriae to the VPS and prove it is serving. Never uses pm2 restart (it would keep the old env).
# Run from the repo root on the Mac: sh scripts/deploy.sh
set -eu
HOST=solwatch
cd "$(dirname "$0")/.."
echo "== syntax + tests"
for f in server/server.js server/lib/*.js web/app.js; do node --check "$f"; done
(cd server && node --test --test-reporter=tap test/*.test.js 2>&1 | grep -E '^# (pass|fail)' | tee /dev/stderr | grep -q '^# fail 0')
echo "== upload"
rsync -a --exclude 'data/feriae.db*' --exclude 'data/tg-send.jsonl' --exclude node_modules server/ $HOST:/opt/feriae/server/
rsync -a web/ $HOST:/opt/feriae/web/
echo "== reload (delete + start + save)"
ssh $HOST 'pm2 flush feriae >/dev/null 2>&1; pm2 delete feriae >/dev/null 2>&1 || true; pm2 start /opt/feriae/server/server.js --name feriae --node-args="--env-file=/opt/feriae/.env --disable-warning=ExperimentalWarning --max-old-space-size=640" --max-memory-restart 800M --cwd /opt/feriae >/dev/null && pm2 save >/dev/null'
echo "== health check"
sleep 6
ssh $HOST 'sh -s' <<'REMOTE'
set -eu
fail() { echo "HEALTH FAIL: $1"; pm2 logs feriae --lines 15 --nostream 2>&1 | tail -16; exit 1; }
pm2 jlist | python3 -c "import sys,json;p=[x for x in json.load(sys.stdin) if x['name']=='feriae'];sys.exit(0 if p and p[0]['pm2_env']['status']=='online' and p[0]['pm2_env']['restart_time']==0 else 1)" || fail "pm2 not online with 0 restarts"
curl -fsS localhost:3047/api/health | grep -q '"ok":true' || fail "/api/health"
curl -fsS localhost:3047/api/weekend | python3 -c "import sys,json;d=json.load(sys.stdin);assert d['prices'] and all(p['weekendDex'] for p in d['prices'] if p['tracked']), 'no live CoinGecko prices';assert d['aggregate']['calibration']['label']" || fail "/api/weekend (prices or calibration)"
curl -fsS localhost:3047/api/model | python3 -c "import sys,json;d=json.load(sys.stdin);assert len(d['calibrations'])==4" || fail "/api/model"
sleep 20
pm2 jlist | python3 -c "import sys,json;p=[x for x in json.load(sys.stdin) if x['name']=='feriae'];sys.exit(0 if p[0]['pm2_env']['restart_time']==0 else 1)" || fail "restarted within 20 s"
grep -ciE 'error|tg getUpdates status' /root/.pm2/logs/feriae-error.log | awk '{ if ($1>0) print "note: error log has " $1 " lines (check pm2 logs feriae --err)" }'
echo "HEALTH OK"
REMOTE
curl -fsS https://feriae.ochinimus.app/api/health | grep -q '"ok":true' && echo "public tunnel OK"
