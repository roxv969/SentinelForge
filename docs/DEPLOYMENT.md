# Deployment Guide

## 1. Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run `db/schema.sql`.
3. Run the seed files in order:
   - `db/seed/difficulties.sql`
   - `db/seed/checks.sql`
4. Copy your project URL, `anon` key, and `service_role` key from **Project Settings -> API**.

## 2. Vercel (Web Portal)

1. Import the `sentinel-forge` repository into Vercel and set **Root Directory** to `web`.
2. Configure the following environment variables (matching `web/.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AGENT_HMAC_SECRET` (generate a 32-byte random hex string)
   - `ADMIN_PASSWORD_HASH` (SHA-256 hex digest of your admin password)
3. Deploy the application.

## 3. Agent Configuration

On the target Ubuntu VM:

```bash
cd agent
cp config.example.yaml config.yaml
```

Edit `config.yaml`:
- Set `portal_url` to your deployed Vercel URL.
- Set `agent_hmac_secret` to match `AGENT_HMAC_SECRET`.

Install the agent and systemd service:

```bash
sudo bash agent/kiosk/install-kiosk.sh
```

## 4. Provision Target VM

In an **isolated lab/competition network**, run the vulnerability provisioning script:

```bash
sudo bash image/build/provision.sh
```

## 5. Run a Competition Session

1. Open `/admin` on the web portal and log in with your admin password.
2. Create a new session (choose tier: `easy`, `medium`, `hard`, or `fitcom`).
3. Click **Start** and share the generated `session_code` with participants.
4. Participants register via the local Kiosk UI (`http://127.0.0.1:9090`).
5. Monitor live standings on `/` and audit logs on `/admin`.
