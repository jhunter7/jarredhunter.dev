# jarredhunter.com

A static page on unprivileged nginx, deployed to the same k3s cluster as jarredhunter.dev. No build step and
no dependencies. Its image (`jhunter7/jhcom`) and namespace (`jhcom`) are its own.

The only third-party requests go to Umami Cloud, which counts page views. This site has its own
Umami account and website ID, separate from jarredhunter.dev's, because the free plan covers one site per account.

- `site/` the page, its fonts and images. `js/` has one module per experiment, plus the seal, the looks and the menu.
- `nginx/default.conf` security headers, caching, and the HTTPS and www redirects.
- `k8s/site.yaml` namespace, Deployment, Service and Ingresses.
- `test/smoke.sh` checks a built image the way the cluster runs it. `test/logic.test.mjs` checks the experiments'
  logic, `test/rego.test.mjs` compares the policy game with the real Open Policy Agent, and `test/e2e/` drives the
  page in Chromium, Firefox and WebKit, including an accessibility check of all five looks. CI runs all of them.
- `tools/train-bpe.mjs` retrains the tokenizer from the blog posts. Update the page's "two write-ups" if you do.

The security policy sets `require-trusted-types-for 'script'`, so `innerHTML` and friends throw. Build elements with
`h()` from `js/dom.js`. `/pod` returns the name of the pod that answered, for the "Ask the real cluster" button.

## Work on it

```bash
cd com/site && python3 -m http.server 5501      # quick preview
docker build -t jhcom com && com/test/smoke.sh jhcom   # from the repository root
node --test com/test/logic.test.mjs
```

## Deploy

Merging a change in `com/` to `main` runs `.github/workflows/com-deploy.yml`: build, test, push, apply
`k8s/site.yaml`, wait for the rollout. It uses the same five secrets as jarredhunter.dev. If the rollout reports
`ImagePullBackOff`, make `jhunter7/jhcom` public on Docker Hub.

To roll back: `kubectl -n jhcom rollout undo deployment/jhcom-website`

## Point the domain at it

1. See the new site on the VPS before DNS moves (`-k` because the certificate can't be issued yet):

   ```bash
   curl -k --resolve jarredhunter.com:443:VPS_IP https://jarredhunter.com/ | head
   ```

   To see it in a browser, add `VPS_IP jarredhunter.com` to `/etc/hosts` for a moment.
2. Write down the current DNS records. Leave the MX and TXT records alone, since email depends on them.
3. Set `A @` to the VPS address and `CNAME www` to `jarredhunter.com`.
4. Delete any old `AAAA` records on `@` and `www`. Let's Encrypt tries IPv6 first, so a leftover one blocks the
   certificate.
5. Watch the certificate: `kubectl -n jhcom get certificate -w`. Both names must resolve to the VPS.

The certificate request keeps retrying from the first deploy, waiting longer each time. If it isn't ready ten
minutes after DNS has moved, start it afresh: `kubectl -n jhcom delete certificate jhcom-tls`. cert-manager
creates it again from the Ingress.
