# TikTok Lead Bot - Deployment Guide

## Prerequisites
- Node.js 18+ 
- PostgreSQL database
- Discord bot token
- Apify API token

## Environment Variables

Create a `.env` file with the following:

```
DATABASE_URL=postgresql://username:password@host:5432/database_name
DISCORD_BOT_TOKEN=your_discord_bot_token
DISCORD_CHANNEL_ID=your_channel_id
APIFY_API_TOKEN=your_apify_token
SESSION_SECRET=any_random_string
PORT=5000
```

## Deployment Options

### Option 1: Railway.app (Recommended)

1. Create account at [railway.app](https://railway.app)
2. Click "New Project" > "Deploy from GitHub repo"
3. Connect your GitHub and select your repo
4. Railway auto-detects Node.js and runs `npm run build` then `npm start`
5. Add a PostgreSQL database: Click "+ New" > "Database" > "PostgreSQL"
6. Add environment variables in the "Variables" tab
7. Your bot will auto-deploy and run 24/7

### Option 2: Render.com

1. Create account at [render.com](https://render.com)
2. Create a "Background Worker" (not Web Service) for 24/7 operation
3. Connect your GitHub repo
4. Set build command: `npm install && npm run build`
5. Set start command: `npm start`
6. Add PostgreSQL database from Render dashboard
7. Add environment variables

### Option 3: Fly.io

1. Install flyctl: `curl -L https://fly.io/install.sh | sh`
2. Login: `fly auth login`
3. Launch: `fly launch`
4. Create database: `fly postgres create`
5. Set secrets:
   ```
   fly secrets set DISCORD_BOT_TOKEN=xxx
   fly secrets set DISCORD_CHANNEL_ID=xxx
   fly secrets set APIFY_API_TOKEN=xxx
   fly secrets set SESSION_SECRET=xxx
   ```
6. Deploy: `fly deploy`

### Option 4: DigitalOcean Droplet

1. Create a $6/month droplet (Ubuntu 22.04)
2. SSH into the droplet
3. Install Node.js:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```
4. Install PostgreSQL:
   ```bash
   sudo apt install postgresql postgresql-contrib
   sudo -u postgres createuser --interactive
   sudo -u postgres createdb tiktok_leads
   ```
5. Clone your repo and install dependencies:
   ```bash
   git clone <your-repo-url>
   cd <repo-name>
   npm install
   npm run build
   ```
6. Create `.env` file with your variables
7. Use PM2 to keep it running:
   ```bash
   npm install -g pm2
   pm2 start npm --name "tiktok-bot" -- start
   pm2 save
   pm2 startup
   ```

## Database Setup

After connecting your database, run migrations:

```bash
npm run db:push
```

This creates the required tables (sounds, leads, bot_settings, blocked_creators).

## Commands Available

Once running, use these Discord commands:
- `!addsound <url>` - Add a TikTok sound to track
- `!listsounds` - List all tracked sounds
- `!removesound <id>` - Remove a sound
- `!stats` - View lead generation metrics
- `!topsounds` - See best performing sounds
- `!schedule [cron]` - View/set auto-scrape schedule
- `!export [day|week|month|all]` - Export leads
- `!block @username` - Block a creator
- `!unblock @username` - Unblock a creator
- `!blocklist` - View blocked creators
- `!help` - Show all commands

## Troubleshooting

**Bot not connecting:**
- Check DISCORD_BOT_TOKEN is correct
- Ensure bot has "Message Content Intent" enabled in Discord Developer Portal

**Database errors:**
- Verify DATABASE_URL is correct
- Run `npm run db:push` to create tables

**No leads posting:**
- Check DISCORD_CHANNEL_ID is correct
- Verify APIFY_API_TOKEN is valid
- Make sure bot has permission to post in the channel
