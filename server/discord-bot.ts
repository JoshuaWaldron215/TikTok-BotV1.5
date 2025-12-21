import { Client, GatewayIntentBits, Message, TextChannel, EmbedBuilder } from "discord.js";
import cron, { ScheduledTask } from "node-cron";
import { storage } from "./storage";
import { 
  extractSoundIdFromUrl, 
  scrapeVideosBySound, 
  filterAndRankLeads,
  formatNumber,
  DEFAULT_FILTERS,
  type QualifiedLead,
  type FilterSettings
} from "./apify";

const MAX_LEADS_PER_SOUND = 2;  // Top 2 leads per sound for variety
const MAX_LEADS_PER_RUN = 12;   // Hard cap on total leads posted per run
const DELAY_BETWEEN_POSTS_MS = 1000;

// Filter setting keys for database storage
const FILTER_KEYS = {
  maxVideoAgeDays: "filter_maxVideoAgeDays",
  maxFollowers: "filter_maxFollowers", 
  minFollowers: "filter_minFollowers",
  minViews: "filter_minViews",
  minEngagement: "filter_minEngagement",
  highPriorityThreshold: "filter_highPriorityThreshold",
};

async function getFilterSettings(): Promise<FilterSettings> {
  const settings: FilterSettings = { ...DEFAULT_FILTERS };
  
  for (const [key, dbKey] of Object.entries(FILTER_KEYS)) {
    const value = await storage.getSetting(dbKey);
    if (value !== undefined) {
      (settings as any)[key] = parseFloat(value);
    }
  }
  
  return settings;
}

async function getHighPriorityThreshold(): Promise<number> {
  const value = await storage.getSetting(FILTER_KEYS.highPriorityThreshold);
  return value ? parseFloat(value) : DEFAULT_FILTERS.highPriorityThreshold;
}

let discordClient: Client | null = null;
let leadsChannelId: string | null = null;
let currentCronJob: ScheduledTask | null = null;

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getPostedCreators(): Promise<Set<string>> {
  const leads = await storage.getAllLeads();
  const blocked = await storage.getBlockedCreators();
  const postedUsernames = leads.map(lead => lead.username);
  const blockedUsernames = blocked.map(b => b.username);
  return new Set([...postedUsernames, ...blockedUsernames]);
}

function createLeadEmbed(lead: QualifiedLead, highPriorityThreshold: number): EmbedBuilder {
  const isHighPriority = lead.engagementRate >= highPriorityThreshold;
  const color = isHighPriority ? 0xFFD700 : 0x00D4AA;
  
  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`${isHighPriority ? "[HIGH PRIORITY] " : ""}@${lead.username}`)
    .setURL(lead.profileUrl)
    .addFields(
      { name: "Profile", value: `[View Profile](${lead.profileUrl})`, inline: true },
      { name: "Followers", value: formatNumber(lead.followerCount), inline: true },
      { name: "Engagement", value: `${lead.engagementRate.toFixed(1)}%${isHighPriority ? " (HIGH)" : ""}`, inline: true },
      { name: "Video Views", value: formatNumber(lead.videoViews), inline: true },
      { name: "Video Likes", value: formatNumber(lead.videoLikes), inline: true },
      { name: "Sound", value: lead.soundName.substring(0, 50), inline: true },
      { name: "Video Link", value: `[Watch Video](${lead.videoUrl})`, inline: false },
    )
    .setTimestamp();

  if (isHighPriority) {
    embed.setDescription(`This creator has exceptional engagement (>${highPriorityThreshold}%) - consider prioritizing outreach!`);
  }

  return embed;
}

async function postLeadsToDiscord(leads: QualifiedLead[], soundId: number): Promise<number> {
  if (!discordClient || !leadsChannelId) {
    console.error("Discord client or channel ID not configured");
    return 0;
  }

  const channel = discordClient.channels.cache.get(leadsChannelId) as TextChannel;
  if (!channel) {
    console.error("Could not find leads channel");
    return 0;
  }

  const highPriorityThreshold = await getHighPriorityThreshold();
  let postedCount = 0;

  for (const lead of leads) {
    try {
      const embed = createLeadEmbed(lead, highPriorityThreshold);
      await channel.send({ embeds: [embed] });
      
      await storage.addLead({
        username: lead.username,
        profileUrl: lead.profileUrl,
        soundId: soundId,
        followerCount: lead.followerCount,
        videoViews: lead.videoViews,
        videoLikes: lead.videoLikes,
        engagementRate: lead.engagementRate.toFixed(2),
        videoUrl: lead.videoUrl,
      });
      
      postedCount++;
      await delay(DELAY_BETWEEN_POSTS_MS);
    } catch (error) {
      console.error(`Error posting lead ${lead.username}:`, error);
    }
  }

  return postedCount;
}

async function processSoundUrl(soundUrl: string, message?: Message): Promise<{ success: boolean; message: string; leadsPosted?: number }> {
  const soundId = extractSoundIdFromUrl(soundUrl);
  
  if (!soundId) {
    return { success: false, message: "Could not extract sound ID from URL. Please provide a valid TikTok sound URL." };
  }

  const existingSound = await storage.getSoundBySoundId(soundId);
  let sound;
  let isRescrape = false;
  
  if (existingSound && existingSound.active) {
    sound = existingSound;
    isRescrape = true;
    if (message) {
      await message.reply(`Re-scraping sound for new creators...`);
    }
  } else if (existingSound && !existingSound.active) {
    sound = await storage.reactivateSoundBySoundId(soundId, soundUrl);
    if (message) {
      await message.reply(`Sound reactivated! Scraping for creators...`);
    }
  } else {
    sound = await storage.addSound({
      soundId,
      soundUrl,
      soundName: null,
      active: true,
    });
  }

  if (!sound) {
    return { success: false, message: "Failed to add or reactivate sound." };
  }

  const videos = await scrapeVideosBySound(soundUrl);
  
  if (videos.length === 0) {
    return { success: true, message: "Sound added but no videos found. The scraper may need time to process." };
  }

  const postedCreators = await getPostedCreators();
  const soundName = videos[0]?.musicMeta?.musicName || "Unknown Sound";
  
  if (!sound.soundName && soundName !== "Unknown Sound") {
    const updated = await storage.updateSoundName(sound.id, soundName);
    if (updated) {
      sound = updated;
    }
  }

  const filters = await getFilterSettings();
  const qualifiedLeads = filterAndRankLeads(videos, soundName, soundUrl, postedCreators, filters);
  const leadsToPost = qualifiedLeads.slice(0, MAX_LEADS_PER_RUN);

  if (leadsToPost.length === 0) {
    const action = isRescrape ? "Re-scraped" : "Sound added";
    return { success: true, message: `${action}! Found ${videos.length} videos but none qualified (need <${formatNumber(filters.maxFollowers)} followers, >=${formatNumber(filters.minViews)} views, >=${filters.minEngagement}% engagement, posted within ${filters.maxVideoAgeDays} days).` };
  }

  const postedCount = await postLeadsToDiscord(leadsToPost, sound.id);

  return { 
    success: true, 
    message: `Sound added! Posted ${postedCount} qualified leads from ${videos.length} videos analyzed.`,
    leadsPosted: postedCount 
  };
}

async function runAutoScrape(): Promise<void> {
  console.log("Starting automated scrape...");
  
  if (!discordClient || !leadsChannelId) {
    console.error("Discord client or channel ID not configured for auto-scrape");
    return;
  }

  const channel = discordClient.channels.cache.get(leadsChannelId) as TextChannel;
  if (!channel) {
    console.error("Could not find leads channel for auto-scrape");
    return;
  }

  const activeSounds = await storage.getActiveSounds();
  
  if (activeSounds.length === 0) {
    console.log("No active sounds to scrape");
    return;
  }

  await channel.send(`Starting automated scrape for ${activeSounds.length} active sound(s)...`);

  const allQualifiedLeads: Array<QualifiedLead & { dbSoundId: number }> = [];
  const postedCreators = await getPostedCreators();

  const filters = await getFilterSettings();

  for (const sound of activeSounds) {
    try {
      const videos = await scrapeVideosBySound(sound.soundUrl);
      const soundName = sound.soundName || videos[0]?.musicMeta?.musicName || "Unknown Sound";
      const qualifiedLeads = filterAndRankLeads(videos, soundName, sound.soundUrl, postedCreators, filters);
      
      // Take top 2 leads per sound for variety across sounds
      let soundLeadCount = 0;
      for (const lead of qualifiedLeads) {
        if (!postedCreators.has(lead.username) && soundLeadCount < MAX_LEADS_PER_SOUND) {
          allQualifiedLeads.push({ ...lead, dbSoundId: sound.id });
          postedCreators.add(lead.username);
          soundLeadCount++;
        }
      }
      
      await delay(2000);
    } catch (error) {
      console.error(`Error processing sound ${sound.soundId}:`, error);
    }
  }

  // Sort by engagement and apply hard global cap
  allQualifiedLeads.sort((a, b) => b.engagementRate - a.engagementRate);
  const leadsToPost = allQualifiedLeads.slice(0, MAX_LEADS_PER_RUN);

  if (leadsToPost.length === 0) {
    await channel.send("Auto-scrape complete. No new qualified leads found.");
    return;
  }

  const highPriorityThreshold = await getHighPriorityThreshold();
  let postedCount = 0;
  for (const lead of leadsToPost) {
    try {
      const embed = createLeadEmbed(lead, highPriorityThreshold);
      await channel.send({ embeds: [embed] });
      
      await storage.addLead({
        username: lead.username,
        profileUrl: lead.profileUrl,
        soundId: lead.dbSoundId,
        followerCount: lead.followerCount,
        videoViews: lead.videoViews,
        videoLikes: lead.videoLikes,
        engagementRate: lead.engagementRate.toFixed(2),
        videoUrl: lead.videoUrl,
      });
      
      postedCount++;
      await delay(DELAY_BETWEEN_POSTS_MS);
    } catch (error) {
      console.error(`Error posting lead ${lead.username}:`, error);
    }
  }

  await channel.send(`Auto-scrape complete! Posted ${postedCount} new leads from ${activeSounds.length} sound(s).`);
  console.log(`Auto-scrape complete: ${postedCount} leads posted`);
}

async function handleAddSound(message: Message, args: string[]): Promise<void> {
  if (args.length === 0) {
    await message.reply("Usage: `!addsound <tiktok_sound_url>`\nExample: `!addsound https://www.tiktok.com/music/original-sound-1234567890`");
    return;
  }

  const soundUrl = args[0];
  
  if (!soundUrl.includes("tiktok.com")) {
    await message.reply("Please provide a valid TikTok sound URL.");
    return;
  }

  await message.reply("Processing sound... This may take a moment.");
  
  const result = await processSoundUrl(soundUrl, message);
  await message.reply(result.message);
}

async function handleListSounds(message: Message): Promise<void> {
  const activeSounds = await storage.getActiveSounds();
  
  if (activeSounds.length === 0) {
    await message.reply("No active sounds being tracked. Use `!addsound <url>` to add one.");
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle("Active TikTok Sounds")
    .setDescription(
      activeSounds.map((sound, index) => 
        `**${index + 1}.** ID: \`${sound.id}\` | Sound ID: \`${sound.soundId}\`\n${sound.soundName || "Unknown"}\n[View Sound](${sound.soundUrl})`
      ).join("\n\n")
    )
    .setFooter({ text: `${activeSounds.length} sound(s) being tracked` })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

async function handleRemoveSound(message: Message, args: string[]): Promise<void> {
  if (args.length === 0) {
    await message.reply("Usage: `!removesound <sound_id or sound_url>`\nExample: `!removesound 1` or `!removesound https://www.tiktok.com/music/...`");
    return;
  }

  const input = args[0];
  let sound;

  if (input.includes("tiktok.com")) {
    const soundId = extractSoundIdFromUrl(input);
    if (soundId) {
      sound = await storage.deactivateSoundBySoundId(soundId);
    }
  } else {
    const id = parseInt(input, 10);
    if (!isNaN(id)) {
      sound = await storage.deactivateSound(id);
    }
  }

  if (sound) {
    await message.reply(`Sound "${sound.soundName || sound.soundId}" has been deactivated and will no longer be scraped.`);
  } else {
    await message.reply("Sound not found. Use `!listsounds` to see active sounds.");
  }
}

async function handleStats(message: Message): Promise<void> {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  
  const allLeads = await storage.getAllLeads();
  const dailyLeads = await storage.getLeadsSince(oneDayAgo);
  const weeklyLeads = await storage.getLeadsSince(oneWeekAgo);
  
  const activeSounds = await storage.getActiveSounds();
  const highPriorityThreshold = await getHighPriorityThreshold();
  
  const highPriorityDaily = dailyLeads.filter(l => parseFloat(l.engagementRate || "0") >= highPriorityThreshold);
  const highPriorityWeekly = weeklyLeads.filter(l => parseFloat(l.engagementRate || "0") >= highPriorityThreshold);
  
  const avgEngagementWeekly = weeklyLeads.length > 0 
    ? weeklyLeads.reduce((sum, l) => sum + parseFloat(l.engagementRate || "0"), 0) / weeklyLeads.length 
    : 0;

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle("Lead Generation Statistics")
    .addFields(
      { name: "Last 24 Hours", value: `${dailyLeads.length} leads (${highPriorityDaily.length} high-priority)`, inline: true },
      { name: "Last 7 Days", value: `${weeklyLeads.length} leads (${highPriorityWeekly.length} high-priority)`, inline: true },
      { name: "All Time", value: `${allLeads.length} leads total`, inline: true },
      { name: "Active Sounds", value: `${activeSounds.length} sounds being tracked`, inline: true },
      { name: "Avg Engagement (7d)", value: `${avgEngagementWeekly.toFixed(1)}%`, inline: true },
      { name: "High Priority Rate", value: weeklyLeads.length > 0 ? `${((highPriorityWeekly.length / weeklyLeads.length) * 100).toFixed(1)}%` : "N/A", inline: true },
    )
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

async function handleTopSounds(message: Message): Promise<void> {
  const soundStats = await storage.getLeadsCountBySound();
  
  if (soundStats.length === 0) {
    await message.reply("No leads have been generated yet. Add sounds and wait for scraping to find leads!");
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle("Top Performing Sounds")
    .setDescription(
      soundStats.slice(0, 10).map((stat, index) => 
        `**${index + 1}.** ${stat.soundName || "Unknown Sound"}\n` +
        `Leads: ${stat.count} | Avg Engagement: ${stat.avgEngagement.toFixed(1)}%`
      ).join("\n\n")
    )
    .setFooter({ text: `${soundStats.length} sound(s) have generated leads` })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

async function handleSchedule(message: Message, args: string[]): Promise<void> {
  if (args.length === 0) {
    const currentSchedule = await storage.getSetting("cron_schedule") || "0 9,21 * * *";
    await message.reply(
      `**Current Schedule:** \`${currentSchedule}\`\n\n` +
      `**Usage:** \`!schedule <cron_expression>\`\n` +
      `**Examples:**\n` +
      `- \`!schedule 0 9,21 * * *\` - 9 AM and 9 PM daily (default)\n` +
      `- \`!schedule 0 */6 * * *\` - Every 6 hours\n` +
      `- \`!schedule 0 12 * * *\` - Once at noon daily\n\n` +
      `Note: Changes take effect on the next bot restart.`
    );
    return;
  }

  const cronExpression = args.join(" ");
  
  if (!cron.validate(cronExpression)) {
    await message.reply("Invalid cron expression. Please provide a valid cron schedule.");
    return;
  }

  await storage.setSetting("cron_schedule", cronExpression);
  
  if (currentCronJob) {
    currentCronJob.stop();
  }
  
  currentCronJob = cron.schedule(cronExpression, () => {
    console.log(`Running scheduled scrape (custom schedule: ${cronExpression})...`);
    runAutoScrape();
  });
  
  await message.reply(`Schedule updated to: \`${cronExpression}\`\nThe new schedule is now active.`);
}

async function handleBlock(message: Message, args: string[]): Promise<void> {
  if (args.length === 0) {
    await message.reply("Usage: `!block @username [reason]`\nExample: `!block @johndoe wrong demographic`");
    return;
  }

  const username = args[0].replace(/^@/, '').toLowerCase();
  const reason = args.slice(1).join(' ') || undefined;

  try {
    await storage.blockCreator(username, reason);
    await message.reply(`Blocked @${username}. They will no longer appear in lead suggestions.${reason ? ` Reason: ${reason}` : ''}`);
  } catch (error) {
    console.error("Error blocking creator:", error);
    await message.reply("Failed to block creator. Please try again.");
  }
}

async function handleUnblock(message: Message, args: string[]): Promise<void> {
  if (args.length === 0) {
    await message.reply("Usage: `!unblock @username`\nExample: `!unblock @johndoe`");
    return;
  }

  const username = args[0].replace(/^@/, '').toLowerCase();

  const success = await storage.unblockCreator(username);
  if (success) {
    await message.reply(`Unblocked @${username}. They may appear in future lead suggestions.`);
  } else {
    await message.reply(`@${username} was not found in the block list.`);
  }
}

async function handleBlocklist(message: Message): Promise<void> {
  const blocked = await storage.getBlockedCreators();
  
  if (blocked.length === 0) {
    await message.reply("No creators are currently blocked. Use `!block @username` to block someone.");
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0xFF6B6B)
    .setTitle("Blocked Creators")
    .setDescription(
      blocked.map((b, index) => 
        `**${index + 1}.** @${b.username}${b.reason ? ` - ${b.reason}` : ''}`
      ).join("\n")
    )
    .setFooter({ text: `${blocked.length} creator(s) blocked` })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

async function handleExport(message: Message, args: string[]): Promise<void> {
  const period = args[0]?.toLowerCase() || "all";
  let leads;
  let periodLabel;

  const now = new Date();
  
  switch (period) {
    case "day":
    case "daily":
      leads = await storage.getLeadsSince(new Date(now.getTime() - 24 * 60 * 60 * 1000));
      periodLabel = "Last 24 hours";
      break;
    case "week":
    case "weekly":
      leads = await storage.getLeadsSince(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));
      periodLabel = "Last 7 days";
      break;
    case "month":
    case "monthly":
      leads = await storage.getLeadsSince(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
      periodLabel = "Last 30 days";
      break;
    default:
      leads = await storage.getAllLeads();
      periodLabel = "All time";
  }

  if (leads.length === 0) {
    await message.reply(`No leads found for ${periodLabel.toLowerCase()}.`);
    return;
  }

  const csvHeader = "Username,Profile URL,Followers,Views,Likes,Engagement %,Video URL,Posted At";
  const csvRows = leads.map(lead => 
    `${lead.username},${lead.profileUrl},${lead.followerCount || 0},${lead.videoViews || 0},${lead.videoLikes || 0},${lead.engagementRate || "0"},${lead.videoUrl || ""},${lead.postedAt?.toISOString() || ""}`
  );
  const csvContent = [csvHeader, ...csvRows].join("\n");

  if (csvContent.length < 1900) {
    await message.reply(`**Lead Export - ${periodLabel} (${leads.length} leads)**\n\`\`\`csv\n${csvContent}\n\`\`\``);
  } else {
    const summary = leads.slice(0, 20).map(l => 
      `@${l.username} | ${l.engagementRate}% | ${formatNumber(l.videoViews || 0)} views`
    ).join("\n");
    
    await message.reply(
      `**Lead Export - ${periodLabel} (${leads.length} leads)**\n\n` +
      `Top 20 leads:\n\`\`\`\n${summary}\n\`\`\`\n` +
      `*Full export has ${leads.length} leads. Contact admin for full CSV export.*`
    );
  }
}

async function handleSetFilter(message: Message, args: string[]): Promise<void> {
  if (args.length < 2) {
    await message.reply(
      `**Usage:** \`!setfilter <name> <value>\`\n\n` +
      `**Available filters:**\n` +
      `- \`minFollowers\` - Minimum follower count (default: 900)\n` +
      `- \`maxFollowers\` - Maximum follower count (default: 200000)\n` +
      `- \`minViews\` - Minimum video views (default: 25000)\n` +
      `- \`minEngagement\` - Minimum engagement % (default: 4)\n` +
      `- \`maxVideoAgeDays\` - Max video age in days (default: 16)\n` +
      `- \`highPriorityThreshold\` - Engagement % for gold highlight (default: 15)\n\n` +
      `**Examples:**\n` +
      `\`!setfilter minFollowers 1000\`\n` +
      `\`!setfilter minViews 50000\`\n` +
      `\`!setfilter minEngagement 5\``
    );
    return;
  }

  const filterName = args[0].toLowerCase();
  const value = parseFloat(args[1]);

  if (isNaN(value)) {
    await message.reply("Please provide a valid number for the filter value.");
    return;
  }

  const filterKeyMap: Record<string, string> = {
    minfollowers: FILTER_KEYS.minFollowers,
    maxfollowers: FILTER_KEYS.maxFollowers,
    minviews: FILTER_KEYS.minViews,
    minengagement: FILTER_KEYS.minEngagement,
    maxvideoagedays: FILTER_KEYS.maxVideoAgeDays,
    highprioritythreshold: FILTER_KEYS.highPriorityThreshold,
  };

  const dbKey = filterKeyMap[filterName];
  if (!dbKey) {
    await message.reply(`Unknown filter: \`${filterName}\`. Use \`!setfilter\` to see available filters.`);
    return;
  }

  await storage.setSetting(dbKey, value.toString());
  await message.reply(`Filter \`${filterName}\` set to \`${value}\`. Changes take effect on next scrape.`);
}

async function handleViewFilters(message: Message): Promise<void> {
  const filters = await getFilterSettings();
  
  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle("Current Filter Settings")
    .addFields(
      { name: "Min Followers", value: formatNumber(filters.minFollowers), inline: true },
      { name: "Max Followers", value: formatNumber(filters.maxFollowers), inline: true },
      { name: "Min Views", value: formatNumber(filters.minViews), inline: true },
      { name: "Min Engagement", value: `${filters.minEngagement}%`, inline: true },
      { name: "Max Video Age", value: `${filters.maxVideoAgeDays} days`, inline: true },
      { name: "High Priority", value: `${filters.highPriorityThreshold}%+`, inline: true },
    )
    .setDescription("Use `!setfilter <name> <value>` to change a filter.\nUse `!resetfilters` to restore defaults.")
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

async function handleResetFilters(message: Message): Promise<void> {
  for (const dbKey of Object.values(FILTER_KEYS)) {
    await storage.setSetting(dbKey, "");
  }
  
  // Re-set with defaults
  await storage.setSetting(FILTER_KEYS.minFollowers, DEFAULT_FILTERS.minFollowers.toString());
  await storage.setSetting(FILTER_KEYS.maxFollowers, DEFAULT_FILTERS.maxFollowers.toString());
  await storage.setSetting(FILTER_KEYS.minViews, DEFAULT_FILTERS.minViews.toString());
  await storage.setSetting(FILTER_KEYS.minEngagement, DEFAULT_FILTERS.minEngagement.toString());
  await storage.setSetting(FILTER_KEYS.maxVideoAgeDays, DEFAULT_FILTERS.maxVideoAgeDays.toString());
  await storage.setSetting(FILTER_KEYS.highPriorityThreshold, DEFAULT_FILTERS.highPriorityThreshold.toString());

  await message.reply("All filters have been reset to defaults.");
}

export async function startDiscordBot(): Promise<void> {
  const token = process.env.DISCORD_BOT_TOKEN;
  const channelId = process.env.DISCORD_CHANNEL_ID;

  if (!token) {
    console.log("DISCORD_BOT_TOKEN not set - Discord bot will not start");
    return;
  }

  if (!channelId) {
    console.log("DISCORD_CHANNEL_ID not set - Discord bot will not start");
    return;
  }

  leadsChannelId = channelId;

  discordClient = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });

  discordClient.on("ready", async () => {
    console.log(`Discord bot logged in as ${discordClient?.user?.tag}`);
    
    const savedSchedule = await storage.getSetting("cron_schedule") || "0 9,21 * * *";
    
    currentCronJob = cron.schedule(savedSchedule, () => {
      console.log(`Running scheduled scrape (${savedSchedule})...`);
      runAutoScrape();
    });
    
    console.log(`Scheduled auto-scrape with: ${savedSchedule}`);
  });

  discordClient.on("messageCreate", async (message: Message) => {
    if (message.author.bot) return;
    if (!message.content.startsWith("!")) return;

    const args = message.content.slice(1).trim().split(/\s+/);
    const command = args.shift()?.toLowerCase();

    switch (command) {
      case "addsound":
        await handleAddSound(message, args);
        break;
      case "listsounds":
        await handleListSounds(message);
        break;
      case "removesound":
        await handleRemoveSound(message, args);
        break;
      case "stats":
        await handleStats(message);
        break;
      case "topsounds":
        await handleTopSounds(message);
        break;
      case "schedule":
        await handleSchedule(message, args);
        break;
      case "export":
        await handleExport(message, args);
        break;
      case "block":
        await handleBlock(message, args);
        break;
      case "unblock":
        await handleUnblock(message, args);
        break;
      case "blocklist":
        await handleBlocklist(message);
        break;
      case "setfilter":
        await handleSetFilter(message, args);
        break;
      case "filters":
      case "viewfilters":
        await handleViewFilters(message);
        break;
      case "resetfilters":
        await handleResetFilters(message);
        break;
      case "run":
        await message.reply("Starting manual scrape of all sounds... This may take a few minutes.");
        runAutoScrape();
        break;
      case "help":
        const helpEmbed = new EmbedBuilder()
          .setColor(0x5865F2)
          .setTitle("TikTok Lead Bot Commands")
          .addFields(
            { name: "Sound Management", value: "---", inline: false },
            { name: "!addsound <url>", value: "Add a TikTok sound to track and immediately scrape for creators", inline: false },
            { name: "!listsounds", value: "List all active sounds being tracked", inline: false },
            { name: "!removesound <id or url>", value: "Stop tracking a sound (marks as inactive)", inline: false },
            { name: "Filtering", value: "---", inline: false },
            { name: "!setfilter <name> <value>", value: "Change a filter (minFollowers, maxFollowers, minViews, minEngagement, maxVideoAgeDays, highPriorityThreshold)", inline: false },
            { name: "!filters", value: "View current filter settings", inline: false },
            { name: "!resetfilters", value: "Reset all filters to defaults", inline: false },
            { name: "!block @username [reason]", value: "Block a creator from appearing in future leads", inline: false },
            { name: "!unblock @username", value: "Unblock a previously blocked creator", inline: false },
            { name: "!blocklist", value: "Show all blocked creators", inline: false },
            { name: "Analytics", value: "---", inline: false },
            { name: "!stats", value: "Show daily/weekly lead generation metrics", inline: false },
            { name: "!topsounds", value: "Show best-performing sounds by lead count", inline: false },
            { name: "!export [day|week|month|all]", value: "Export lead history", inline: false },
            { name: "Configuration", value: "---", inline: false },
            { name: "!run", value: "Manually trigger a scrape of all sounds right now", inline: false },
            { name: "!schedule [cron]", value: "View or set the auto-scrape schedule", inline: false },
            { name: "!help", value: "Show this help message", inline: false },
          )
          .setFooter({ text: "Use !filters to see current thresholds" });
        await message.reply({ embeds: [helpEmbed] });
        break;
    }
  });

  try {
    await discordClient.login(token);
  } catch (error) {
    console.error("Failed to start Discord bot:", error);
  }
}
