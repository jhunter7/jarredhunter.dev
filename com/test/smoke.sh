#!/usr/bin/env bash
# Runs the image the way the cluster does and checks what it serves. Usage: com/test/smoke.sh IMAGE
set -euo pipefail
image=${1:?usage: smoke.sh IMAGE}
id=$(docker run -d --read-only --tmpfs /tmp:mode=1777 --user 101:101 --cap-drop ALL \
  --security-opt no-new-privileges -p 127.0.0.1::8080 "$image")
trap 'docker rm -f "$id" >/dev/null' EXIT
base="http://$(docker port "$id" 8080 | head -1)"
for _ in $(seq 40); do curl -fs "$base/healthz" >/dev/null && break; sleep 0.25; done

fail=0
check() { # name, expected pattern, actual
  if grep -Eqi -- "$2" <<<"$3"; then echo "ok    $1"; else echo "FAIL  $1: wanted /$2/"; echo "$3" | head -20; fail=1; fi
}
head_of() { curl -sS -o /dev/null -D - "$@"; }
site=(-H 'Host: jarredhunter.com' -H 'X-Forwarded-Proto: https')

check 'health check'          '^ok'                       "$(curl -sS "$base/healthz")"
check 'homepage'              '^HTTP/1.1 200'             "$(head_of "${site[@]}" "$base/")"
check 'homepage content'      'Jarred<br>Hunter'          "$(curl -sS "${site[@]}" "$base/")"
check 'security policy'       "Content-Security-Policy: default-src 'none'" "$(head_of "${site[@]}" "$base/")"
check 'analytics allowed'     "script-src 'self' https://cloud.umami.is; connect-src 'self' https://cloud.umami.is;" "$(head_of "${site[@]}" "$base/")"
check 'analytics on homepage' 'cloud.umami.is/script.js" data-website-id="[0-9a-f]{8}-[0-9a-f-]{27}"' "$(curl -sS "${site[@]}" "$base/")"
check 'analytics on 404 page' 'cloud.umami.is/script.js" data-website-id="[0-9a-f]{8}-[0-9a-f-]{27}"' "$(curl -sS "${site[@]}" "$base/2019/old-post/")"
check 'raw HTML refused'      "require-trusted-types-for 'script'; trusted-types 'none'" "$(head_of "${site[@]}" "$base/")"
check 'names the pod'          '^[0-9a-f]{12}$'            "$(curl -sS "${site[@]}" "$base/pod")"
check 'script type'           'Content-Type: (application|text)/javascript' "$(head_of "${site[@]}" "$base/js/main.js")"
check 'security contact'      '^Contact: mailto:'         "$(curl -sS "${site[@]}" "$base/.well-known/security.txt")"
check 'page is revalidated'   'Cache-Control: no-cache'   "$(head_of "${site[@]}" "$base/")"
check 'fonts are cached'      'Cache-Control: .*immutable' "$(head_of "${site[@]}" "$base/fonts/geist.woff2")"
check 'font type'             'Content-Type: font/woff2'  "$(head_of "${site[@]}" "$base/fonts/geist.woff2")"
check 'old links get a 404'   '^HTTP/1.1 404'             "$(head_of "${site[@]}" "$base/2019/old-post/")"
check '404 page content'      'Not here'                  "$(curl -sS "${site[@]}" "$base/2019/old-post/")"
check '404 keeps the policy'  'Content-Security-Policy'   "$(head_of "${site[@]}" "$base/2019/old-post/")"
check 'http goes to https'    '^Location: https://jarredhunter.com/x\?y=1' "$(head_of -H 'Host: jarredhunter.com' -H 'X-Forwarded-Proto: http' "$base/x?y=1")"
check 'www goes to the apex'  '^Location: https://jarredhunter.com/' "$(head_of -H 'Host: www.jarredhunter.com' -H 'X-Forwarded-Proto: https' "$base/")"
for f in $(curl -sS "${site[@]}" "$base/" | grep -Eo '(src|href)="/[^"#]+' | cut -d'"' -f2 | sort -u) /img/share.png /sitemap.xml /robots.txt; do
  check "asset $f" '^HTTP/1.1 200' "$(head_of "${site[@]}" "$base$f")"
done
exit $fail
