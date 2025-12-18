import { Client, GatewayIntentBits, Message, TextChannel, EmbedBuilder } from "discord.js";
import cron from "node-cron";
import { storage } from "./storage";
import { 
  extractSoundIdFromUrl, 
  scrapeVideosBySound, 
  filterAndRankLeads,
  formatNumber,
  type QualifiedLead 
} from "./apify";

const MAX_LEADS_PER_RUN = 7;
const DELAY_BETWEEN_POSTS_MS = 1000;

let discordClient: Client | null = null;
let leadsChannelId: string | null = null;

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getPostedCreators(): Promise<Set<string>> {
  const leads = await storage.getAllLeads();
  return new Set(leads.map(lead => lead.username));
}

function createLeadEmbed(lead: QualifiedLead): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x00D4AA)
    .setTitle(`@${lead.username}`)
    .setURL(lead.profileUrl)
    .addFields(
      { name: "Profile", value: `[View Profile](${lead.profileUrl})`, inline: true },
      { name: "Followers", value: formatNumber(lead.followerCount), inline: true },
      { name: "Engagement", value: `${lead.engagementRate.toFixed(1)}%`, inline: true },
      { name: "Video Views", value: formatNumber(lead.videoViews), inline: true },
      { name: "Video Likes", value: formatNumber(lead.videoLikes), inline: true },
      { name: "Sound", value: lead.soundName.substring(0, 50), inline: true },
      { name: "Video Link", value: `[Watch Video](${lead.videoUrl})`, inline: false },
    )
    .setTimestamp();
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

  let postedCount = 0;

  for (const lead of leads) {
    try {
      const embed = createLeadEmbed(lead);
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
  if (existingSound && existingSound.active) {
    return { success: false, message: "This sound is already being tracked!" };
  }

  let sound;
  
  if (existingSound && !existingSound.active) {
    sound = await storage.reactivateSoundBySoundId(soundId, soundUrl);
    
    if (message) {
      await message.reply(`Sound reactivated! Scraping for creators...`);
    }
  } else if (!existingSound) {
    sound = await storage.addSound({
      soundId,
      soundUrl,
      soundName: null,
      active: true,
    });
  } else {
    sound = existingSound;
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

  const qualifiedLeads = filterAndRankLeads(videos, soundName, soundUrl, postedCreators);
  const leadsToPost = qualifiedLeads.slice(0, MAX_LEADS_PER_RUN);

  if (leadsToPost.length === 0) {
    return { success: true, message: `Sound added! Found ${videos.length} videos but none qualified (need <150K followers, >=100K views, >=8% engagement, posted within 7 days).` };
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

  for (const sound of activeSounds) {
    try {
      const videos = await scrapeVideosBySound(sound.soundUrl);
      const soundName = sound.soundName || videos[0]?.musicMeta?.musicName || "Unknown Sound";
      const qualifiedLeads = filterAndRankLeads(videos, soundName, sound.soundUrl, postedCreators);
      
      for (const lead of qualifiedLeads) {
        if (!postedCreators.has(lead.username)) {
          allQualifiedLeads.push({ ...lead, dbSoundId: sound.id });
          postedCreators.add(lead.username);
        }
      }
      
      await delay(2000);
    } catch (error) {
      console.error(`Error processing sound ${sound.soundId}:`, error);
    }
  }

  allQualifiedLeads.sort((a, b) => b.engagementRate - a.engagementRate);
  const leadsToPost = allQualifiedLeads.slice(0, MAX_LEADS_PER_RUN);

  if (leadsToPost.length === 0) {
    await channel.send("Auto-scrape complete. No new qualified leads found.");
    return;
  }

  let postedCount = 0;
  for (const lead of leadsToPost) {
    try {
      const embed = createLeadEmbed(lead);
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

  discordClient.on("ready", () => {
    console.log(`Discord bot logged in as ${discordClient?.user?.tag}`);
    
    cron.schedule("0 9,21 * * *", () => {
      console.log("Running scheduled scrape (9 AM / 9 PM)...");
      runAutoScrape();
    });
    
    console.log("Scheduled auto-scrape for 9 AM and 9 PM daily");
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
      case "help":
        const helpEmbed = new EmbedBuilder()
          .setColor(0x5865F2)
          .setTitle("TikTok Lead Bot Commands")
          .addFields(
            { name: "!addsound <url>", value: "Add a TikTok sound to track and immediately scrape for creators" },
            { name: "!listsounds", value: "List all active sounds being tracked" },
            { name: "!removesound <id or url>", value: "Stop tracking a sound (marks as inactive)" },
            { name: "!help", value: "Show this help message" },
          )
          .setFooter({ text: "Auto-scrapes run at 9 AM and 9 PM daily" });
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
