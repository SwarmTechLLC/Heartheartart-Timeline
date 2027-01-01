#!/usr/bin/env bash
set -euo pipefail

# Only exercise the local gateway with its temporary self-signed certificate.
origin=https://heartheart.art:18443
request() {
  curl --noproxy '*' --resolve heartheart.art:18443:127.0.0.1 -ksS \
    --retry 5 --retry-connrefused --max-time 15 \
    -H 'Accept: text/html,application/json' -H 'Accept-Language: en-US,en;q=0.9' \
    -H 'Sec-Fetch-Site: same-origin' -H 'Sec-Fetch-Mode: navigate' "$@"
}

browser='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
request -f -A "$browser" "$origin/" | grep -F 'Heartheartart | Timeline' > /dev/null
request -f -A "$browser" "$origin/api/" | jq -e '.timeline == "/api/timeline"'
request -f -A "$browser" "$origin/api/timeline" | jq -e '.entries == []'
for agent in GPTBot curl/8; do
  for route in / /api /api/timeline /api/images/test; do
    response=$(request -A "$agent" -w '%{http_code}' "$origin$route")
    [[ "$response" == *"Making sure you're not a bot!"*403 ]]
  done
done
