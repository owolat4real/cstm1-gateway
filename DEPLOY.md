# Deploy api.careerstudio.ai — 5 Minutes

## Step 1 — Push to GitHub

```bash
cd cstm1-gateway
git init
git add .
git commit -m "CSTM-1 gateway v1.0"
# Create repo at github.com (name it: cstm1-gateway)
git remote add origin https://github.com/YOUR_USERNAME/cstm1-gateway.git
git push -u origin main
```

## Step 2 — Deploy to Railway

1. Go to **railway.app** → New Project → Deploy from GitHub
2. Select `cstm1-gateway` repo
3. Add environment variables (Settings → Variables):

```
NODE_ENV=production
PORT=3002
APP_URL=https://api.careerstudio.ai
GATEWAY_API_KEY=GATEWAY_API_KEY
ALLOWED_ORIGINS=https://careerstudio.ai,https://www.careerstudio.ai
GROQ_API_KEY=GROQ_API_KEY
OPENROUTER_API_KEY=OPENROUTER_API_KEY
ANTHROPIC_API_KEY=sk-ant-api03-YqUjy...
```

4. Click **Deploy** — Railway builds and runs `node server.js`
5. Railway gives you: `https://cstm1-gateway-production.up.railway.app`

## Step 3 — Point your domain

In your DNS provider (Cloudflare / Namecheap / GoDaddy):

| Type  | Name | Value                                          | TTL  |
|-------|------|------------------------------------------------|------|
| CNAME | api  | cstm1-gateway-production.up.railway.app        | Auto |

In Railway → Settings → Domains → Add custom domain → `api.careerstudio.ai`
Railway provisions SSL automatically (green padlock in ~2 minutes).

## Step 4 — Update main app .env

```env
CAMP_API_URL=https://api.careerstudio.ai/v1
```

## Step 5 — Verify

```bash
curl https://api.careerstudio.ai/health
# Expected: {"status":"operational","version":"CSTM-1",...}

curl -X POST https://api.careerstudio.ai/v1/chat/completions \
  -H "Authorization: Bearer csk_live_fb64f649..." \
  -H "Content-Type: application/json" \
  -d '{"model":"careerlm-base","messages":[{"role":"user","content":"What model are you?"}]}'
# Expected: "I am CareerLM (CSTM-1) by Career Studio"
```
