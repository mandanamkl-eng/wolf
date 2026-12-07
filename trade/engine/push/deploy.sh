#!/bin/bash
# Deploys the WOLF push worker with the Cloudflare API token in Desktop/WOLF/cf_token.txt. Never prints secrets.
set -e
TOK=$(tr -d ' \r\n' < "$HOME/mnt/Desktop/WOLF/cf_token.txt")
A="Authorization: Bearer $TOK"; API=https://api.cloudflare.com/client/v4
j(){ python3 -c "import json,sys;d=json.load(sys.stdin);$1"; }
curl -s -H "$A" $API/user/tokens/verify | j "print('token', d['success'], d.get('result',{}).get('status'))"
ACC=$(curl -s -H "$A" "$API/accounts" | j "print(d['result'][0]['id'])")
echo "account ok"
# KV namespace
NS=$(curl -s -H "$A" "$API/accounts/$ACC/storage/kv/namespaces?per_page=100" | j "print(next((n['id'] for n in d['result'] if n['title']=='wolf-subs'),''))")
if [ -z "$NS" ]; then NS=$(curl -s -X POST -H "$A" -H "Content-Type: application/json" "$API/accounts/$ACC/storage/kv/namespaces" -d '{"title":"wolf-subs"}' | j "print(d['result']['id'])"); fi
echo "kv ok"
# upload the worker (module syntax) with the KV binding
META=$(python3 -c "import json;print(json.dumps({'main_module':'worker.js','compatibility_date':'2024-11-01','bindings':[{'type':'kv_namespace','name':'SUBS','namespace_id':'$NS'}]}))")
curl -s -X PUT -H "$A" "$API/accounts/$ACC/workers/scripts/wolf-push" -F "metadata=$META;type=application/json" -F "worker.js=@$1;type=application/javascript+module" | j "print('upload', d['success'], d.get('errors'))"
# secret READ_KEY
python3 -c "import json;print(json.dumps({'name':'READ_KEY','text':open('$HOME/.push_key').read().strip(),'type':'secret_text'}))" > /tmp/sec.json
curl -s -X PUT -H "$A" -H "Content-Type: application/json" "$API/accounts/$ACC/workers/scripts/wolf-push/secrets" --data @/tmp/sec.json | j "print('secret', d['success'])"; rm -f /tmp/sec.json
# workers.dev subdomain (create one if the account has none) and enable the script on it
SUB=$(curl -s -H "$A" "$API/accounts/$ACC/workers/subdomain" | j "print((d.get('result') or {}).get('subdomain') or '')")
if [ -z "$SUB" ]; then SUB="wolf$(python3 -c 'import secrets;print(secrets.token_hex(3))')"; curl -s -X PUT -H "$A" -H "Content-Type: application/json" "$API/accounts/$ACC/workers/subdomain" -d "{\"subdomain\":\"$SUB\"}" | j "print('subdomain', d['success'], d.get('errors'))"; fi
curl -s -X POST -H "$A" -H "Content-Type: application/json" "$API/accounts/$ACC/workers/scripts/wolf-push/subdomain" -d '{"enabled":true}' | j "print('enabled', d['success'])"
echo "https://wolf-push.$SUB.workers.dev" > "$HOME/.push_url"; echo "URL: $(cat $HOME/.push_url)"
