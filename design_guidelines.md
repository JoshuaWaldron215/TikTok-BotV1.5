# Design Guidelines - Discord Bot (No Web UI Required)

## Project Type: Backend Automation Only

This project is a **pure Discord bot with no web interface**. There is no frontend to design - all user interaction happens through Discord's existing interface.

## No Design Guidelines Needed

Since this is a backend automation tool that:
- Runs as a background Node.js process
- Listens for Discord commands
- Posts messages to Discord channels
- Has no web UI, landing page, or visual interface

**Traditional design guidelines (typography, spacing, colors, layouts) do not apply.**

## Discord Message Formatting Only

The only "design" consideration is the **structure and content** of Discord lead cards posted to the channel:

### Lead Card Content Structure
```
**[Creator Username]**
🔗 Profile: [TikTok profile URL]
👥 Followers: [count formatted with commas]
📊 Video Stats: [views formatted] views | [likes formatted] likes
📈 Engagement: [percentage]%
🎵 Sound: [sound name/URL]
🎥 Video: [video URL]
---
```

### Formatting Principles
- Use Discord markdown (bold, links, emojis)
- Keep cards scannable with clear hierarchy
- Use emojis for visual scanning
- Include separator between cards
- Present metrics in human-readable formats (e.g., "125,000" not "125000")

## No Further Design Work Required

The engineer should focus on:
- Backend logic and database structure
- Discord.js command handling
- Apify API integration
- Scheduling automation
- Data filtering and ranking algorithms

No visual design, color schemes, typography systems, or layout grids are needed for this project.