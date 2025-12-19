# TikTok Lead Bot

## Overview

A Discord bot for TikTok creator discovery that helps an agency find potential creators to reach out to. The bot automates lead generation by tracking TikTok sounds that humans manually add, then scraping high-performing creators using those sounds and posting qualified leads to a Discord channel.

This is a pure backend automation tool with no web UI required - all user interaction happens through Discord commands.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Backend Architecture
- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js server (serves as base, but primary function is Discord bot)
- **Bot Framework**: discord.js for Discord integration
- **Scheduling**: node-cron for automated lead scraping runs (configurable via Discord)

### Data Flow
1. Users add TikTok sound URLs via Discord commands
2. Bot extracts sound IDs and stores them in the database
3. Scheduled jobs scrape TikTok via Apify API for videos using tracked sounds
4. Bot filters and ranks creators based on engagement metrics
5. Qualified leads are posted as formatted embeds to a designated Discord channel
6. Posted creators are tracked to prevent duplicates
7. High-priority leads (>15% engagement) are highlighted in gold

### Key Design Decisions
- **Soft deletes for sounds**: Uses `active = false` flag instead of hard deletes to maintain data integrity
- **Deduplication**: Tracks all posted usernames to never post the same creator twice
- **Lead qualification**: Filters creators based on follower count, video views, and engagement rate
- **Rate limiting**: 1-second delays between Discord posts to avoid rate limits
- **High-priority highlighting**: Leads with >15% engagement are highlighted with gold color
- **Configurable scheduling**: Cron schedule can be customized via Discord commands

### Database Schema
- **sounds**: Stores TikTok sound URLs with extracted sound IDs, active status, and optional sound names
- **leads**: Stores discovered creators with profile URLs, engagement metrics, and references to the source sound
- **bot_settings**: Stores configuration like custom cron schedules
- **blocked_creators**: Stores usernames of creators to exclude from lead suggestions

### Discord Commands

#### Sound Management
- `!addsound <url>` - Add a TikTok sound to track and immediately scrape for creators
- `!listsounds` - List all active tracked sounds
- `!removesound <id or url>` - Deactivate a sound from tracking

#### Filtering
- `!block @username [reason]` - Block a creator from appearing in future leads
- `!unblock @username` - Unblock a previously blocked creator
- `!blocklist` - Show all blocked creators

#### Analytics
- `!stats` - Show daily/weekly lead generation metrics
- `!topsounds` - Show best-performing sounds by lead count and engagement

#### Data Export
- `!export [day|week|month|all]` - Export lead history for specified period

#### Configuration
- `!schedule [cron]` - View or set the auto-scrape schedule
- `!help` - Show all available commands

### Lead Qualification Filters
- Creator follower count < 150,000
- Video views >= 100,000
- Engagement rate (likes / views) >= 8%
- Video posted within the last 7 days

## External Dependencies

### Third-Party Services
- **Apify API**: TikTok data scraping service using clockworks/tiktok-sound-scraper actor
- **Discord API**: Bot hosting and message delivery via discord.js

### Database
- **PostgreSQL**: Primary data store for sounds, leads, and bot settings
- **Drizzle ORM**: Database access layer with type-safe schema definitions

### Required Environment Variables
- `DATABASE_URL`: PostgreSQL connection string (auto-configured)
- `DISCORD_BOT_TOKEN`: Discord bot authentication token
- `DISCORD_CHANNEL_ID`: Target channel for posting leads
- `APIFY_API_TOKEN`: Apify API authentication

### Frontend (Informational Only)
The project includes a React frontend with shadcn/ui components that displays available Discord commands and bot configuration. The frontend exists only as an informational status page - all user interaction happens through Discord.

## Recent Changes (December 2024)
- Added !stats command for daily/weekly lead generation metrics
- Added !topsounds command for sound performance tracking
- Added !schedule command for configurable scraping schedule
- Added !export command for lead history export
- Added high-priority lead highlighting (gold color for >15% engagement)
- Updated help command with organized command categories
