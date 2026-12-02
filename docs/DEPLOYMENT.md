# Deployment and Free Hosting

## What the app needs

- **One long-lived Node process** for `apps/server` (Express + Socket.IO).
- **WebSocket support** for `/socket.io`.
- The built web app at `apps/web/dist`.
- **Exactly one server instance.** Rooms are in-memory; a restart ends active games, and multiple instances would not share room state.

The production server bundles the engine/AI with esbuild and serves `apps/web/dist` from the same origin, so one service hosts the whole app. The web client uses relative `/socket.io` and `/rooms` URLs, so no CORS or proxy configuration is needed.

## Build and run

```bash
pnpm install --frozen-lockfile --prod=false
pnpm build
PORT=3001 node apps/server/dist/server.js
# or from the repo root:
pnpm start
```

Open `http://localhost:3001`. The health check is `GET /health`.

## Free host comparison

| Host | Free offer | WebSockets | Sleep / cold start | Best for |
|---|---|---|---|---|
| **Render** | Free web service: 512 MB / 0.1 CPU, 750 instance hours/month | Yes | Sleeps after 15 min without HTTP or WebSocket messages; ~1 min cold start | Easiest GitHub deploy |
| **Koyeb** | 1 free web service: 512 MB / 0.1 vCPU, Frankfurt or Washington | Yes | Scales to zero after 1 hour idle; ~5 s cold start | Simple always-available demo |
| **Fly.io** | Free plan: $5 usage/month with a card (new plan, Nov 2026) | Yes | Always-on possible; a tiny machine is ~$2.19/30 days | Always-on with a card |
| **Oracle Cloud Always Free** | 2 AMD micro VMs or 2 OCPU / 12 GB ARM total, 10 TB egress/month | Yes | Always-on, but idle instances may be reclaimed | Best no-cold-start free option |
| **Cloudflare Pages / Vercel / Netlify** | Free static hosting | Not for a long-lived Socket.IO server | N/A | Hotseat and vs-computer only |

Free tiers change; verify the provider page before relying on a number.

## Render (easiest)

1. Push the repo to GitHub.
2. Render Dashboard → **New → Web Service** → connect the repo.
3. Runtime: **Node**.
4. Build command:
   ```bash
   corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm build
   ```
5. Start command:
   ```bash
   pnpm --filter @gruntz/server start
   ```
6. Health check path: `/health`.
7. Instance type: **Free**.
8. Deploy.

The server listens on `PORT`, which Render sets automatically. The first request after 15 minutes of inactivity takes about a minute while the free instance spins up. Render's current free plan keeps a service awake while WebSocket messages are flowing.

## Koyeb

1. Create a **Web Service** from the GitHub repo.
2. Builder: Buildpack (Node) or Dockerfile.
3. Build command:
   ```bash
   corepack enable && pnpm install --frozen-lockfile --prod=false && pnpm build
   ```
4. Run command:
   ```bash
   node apps/server/dist/server.js
   ```
5. Expose port `3001` (or set `PORT=3001`).
6. Choose the Free instance in Frankfurt or Washington.

The free service scales to zero after an hour without traffic. A cold start is usually a few seconds.

## Fly.io

The repository includes a `Dockerfile`.

```bash
fly launch --no-deploy
# In fly.toml, set internal_port = 3001 and force_https = true.
fly deploy --ha=false
fly apps open
```

`--ha=false` deploys one machine, which fits the Free plan. The Free plan requires a card for the $5 monthly usage allowance; a tiny always-on machine currently costs less than that.

## Oracle Cloud Always Free (always-on)

Oracle gives the most generous always-free compute, but you manage the VM.

1. Create an **Always Free** Ubuntu VM. The Ampere A1 shape is currently 2 OCPU / 12 GB total; the AMD micro shapes give 2 × 1 GB.
2. Allow inbound TCP 80 and 443 in the VCN security list.
3. Install Node 22, pnpm, and Caddy:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt-get install -y nodejs caddy
   sudo corepack enable
   ```
4. Clone and build:
   ```bash
   git clone <your-repo> gruntz
   cd gruntz
   pnpm install --frozen-lockfile --prod=false
   pnpm build
   ```
5. Run it under systemd (`/etc/systemd/system/gruntz.service`):
   ```ini
   [Unit]
   Description=Gruntz
   After=network.target

   [Service]
   WorkingDirectory=/home/ubuntu/gruntz
   Environment=PORT=3001
   ExecStart=/usr/bin/node apps/server/dist/server.js
   Restart=always
   User=ubuntu

   [Install]
   WantedBy=multi-user.target
   ```
6. Reverse proxy with Caddy (`/etc/caddy/Caddyfile`):
   ```
   gruntz.example.com {
     reverse_proxy 127.0.0.1:3001
   }
   ```
   Caddy handles WebSocket upgrades automatically.
7. Enable and reload:
   ```bash
   sudo systemctl enable --now gruntz
   sudo systemctl reload caddy
   ```

Oracle may reclaim an Always Free instance that stays under 20% CPU, network, and memory for seven days. Keep backups or accept that risk for a hobby deployment.

## Static-only hosting

`apps/web/dist` can be deployed to Cloudflare Pages, Vercel, or Netlify for free.

- **Hotseat** and **vs computer** work entirely in the browser and need no server.
- **Online rooms** will not work because the client calls relative `/socket.io` and `/rooms`. You would need to add a configurable server URL and CORS/proxy setup. Serving the web from the Node server, as above, avoids that.

## Troubleshooting

- **Health check fails:** confirm the start command is `node apps/server/dist/server.js` and the host passes `PORT`.
- **WebSocket connection fails:** use HTTPS/WSS; most free hosts terminate TLS for you.
- **Rooms disappear after a deploy or restart:** expected. Rooms are in-memory only.
- **Do not scale to multiple instances:** room state is process-local. Keep one replica.
- **First load is slow on Render/Koyeb:** free instances spin down when idle; the first request pays the cold-start cost.
