# Deployment: AWS EC2

**Live URL:** http://34.207.243.180/ (also reachable via the EC2
public DNS name shown in the AWS console).

This documents exactly what was done to get the live demo running, so
the deployment is reproducible and auditable rather than a one-off
manual process nobody could repeat.

## Infrastructure

- One AWS EC2 instance: `t3.small`, Ubuntu 24.04 LTS, provisioned by
  the project author (not by this tool — account creation and billing
  decisions were the author's, consistent with this project's rule of
  not standing up paid infrastructure unilaterally).
- A single instance runs everything: PostgreSQL, the API, and nginx
  serving the built frontend. There is no load balancer, no separate
  database host, and no auto-scaling — appropriate for a kata
  submission demo, not a description of how a real production
  deployment of this system should look.

## Stack on the instance

| Component | How it runs |
|---|---|
| PostgreSQL 16 | Installed via `apt` (Ubuntu's own repository), one local database and role |
| API (`apps/api`) | Compiled with `npm run build` (`tsc`), run as compiled JS under [pm2](https://pm2.keymetrics.io/), which also registers a systemd service (`pm2 startup`) so it survives a reboot |
| Frontend (`apps/web`) | Built with `npm run build` (`vite build`), the static output copied to `/var/www/seatlock` and served directly by nginx |
| Reverse proxy | nginx: serves the built frontend as static files, proxies `/api/*` to the API process on `127.0.0.1:4000`, falls back to `index.html` for any other path (client-side routing) |

The frontend's static files are deliberately **not** served out of
`/home/ubuntu/...`: that directory is `750`, so nginx's `www-data`
user cannot traverse into it. Standard practice is to serve from
`/var/www/`, which is what's done here, with the deploy step copying
the build output there and fixing ownership/permissions afterward.

## One code change made specifically for this deployment

`apps/api` now supports an opt-in `TRUST_PROXY=true` environment
variable (see `src/server.ts` / `src/config/env.ts`). Behind nginx,
every request's actual client address arrives as the loopback address
unless Express is told to trust the one reverse-proxy hop and read
`X-Forwarded-For` instead. Without this, `express-rate-limit` would
key every visitor to the same bucket (the proxy's own address),
turning the Reliability Lab's 5-requests-per-10-minutes limiter in
particular into a shared limit for every visitor combined rather than
a per-visitor one. This is off by default (`false`) so a missing or
misconfigured environment variable fails safe rather than silently
trusting a client-supplied header.

## Secrets

`JWT_SECRET` and the PostgreSQL password were generated with
`openssl rand` directly on the instance and written only to
`apps/api/.env` (`chmod 600`, owned by the deploy user, never
committed). They are not reused from local development and are not
recorded anywhere outside that file.

The demo login credentials shown on the login page
(`admin@seatlock.dev` / `demo@seatlock.dev`) are the same ones
documented in the main README and created by `npm run prisma:seed` —
intentionally not secret, since they exist specifically so a reviewer
can log in without being given anything out-of-band.

## Deploy steps actually run

```bash
# One-time instance setup
sudo apt-get update && sudo apt-get install -y curl git build-essential \
  postgresql postgresql-contrib nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

# Database
sudo -u postgres psql -c "CREATE USER seatlock WITH PASSWORD '...';"
sudo -u postgres psql -c "CREATE DATABASE seatlock OWNER seatlock;"

# Application
git clone https://github.com/Exohubb/SteatLock.git ~/seatlock
cd ~/seatlock && npm install
# apps/api/.env written with DATABASE_URL, JWT_SECRET, CORS_ORIGIN,
# TRUST_PROXY=true (see .env.example for the full variable list)
cd apps/api && npx prisma generate && npx prisma migrate deploy
npm run prisma:seed
npm run build
pm2 start dist/src/server.js --name seatlock-api --time
pm2 save
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u ubuntu --hp /home/ubuntu

cd ../web && npm run build
sudo mkdir -p /var/www/seatlock
sudo rsync -a --delete dist/ /var/www/seatlock/
sudo chown -R www-data:www-data /var/www/seatlock

# nginx site: serves /var/www/seatlock, proxies /api/ to 127.0.0.1:4000,
# falls back to /index.html for client-side routes. See the live
# instance's /etc/nginx/sites-available/seatlock for the exact config.
sudo systemctl reload nginx
```

## Redeploying after a code change

```bash
ssh -i seatlock-ec2.pem ubuntu@34.207.243.180
cd ~/seatlock && git pull
cd apps/api && npm install && npx prisma migrate deploy && npm run build
pm2 restart seatlock-api
cd ../web && npm install && npm run build
sudo rsync -a --delete dist/ /var/www/seatlock/
sudo chown -R www-data:www-data /var/www/seatlock
```

## Verified, not assumed

After deploying, the live app was exercised with a real browser
(Playwright, against the public IP, not `localhost`): the landing
page, demo customer login, opening a real event and booking a real
ticket (immediately cancelled afterward through the app's own cancel
endpoint, to leave the seed data as it was), the admin overview
reflecting that real booking, and the public Review Portal loading its
generated data — all over the actual public internet path, not a
loopback shortcut.

## Known limitations of this deployment

- **HTTP only, no TLS.** The instance has a public IP but no domain
  name attached to it, and a certificate authority cannot issue a
  trusted certificate for a bare IP address. A self-signed certificate
  was considered and rejected: it would make every browser show a
  security warning before a reviewer sees anything, which is a worse
  experience than plain HTTP for a kata demo with no real user data or
  payments involved. Attaching a domain and running Certbot would be
  the real fix, and is a small follow-up if a domain is ever pointed
  at this instance.
- **Single instance, no redundancy.** If this EC2 instance stops, the
  demo stops. There is no backup instance, load balancer, or managed
  database — appropriate for a kata submission, not for anything real.
- **No CI/CD to this instance.** Deploys are the manual steps above,
  run over SSH. The project's GitHub Actions CI still runs the full
  test suite on every push; it does not deploy anywhere.
- **Database backups are whatever EBS snapshotting the author
  configures separately** — none were set up as part of this
  deployment.
