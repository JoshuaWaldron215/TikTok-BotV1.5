import { ApifyClient } from "apify-client";

export interface TikTokVideo {
  id: string;
  text: string;
  createTime: number;
  authorMeta: {
    id: string;
    name: string;
    nickName: string;
    verified: boolean;
    signature: string;
    avatar: string;
    fans: number;
    following: number;
    heart: number;
    video: number;
  };
  musicMeta: {
    musicId: string;
    musicName: string;
    musicAuthor: string;
    musicOriginal: boolean;
    playUrl: string;
  };
  webVideoUrl: string;
  videoMeta: {
    height: number;
    width: number;
    duration: number;
  };
  diggCount: number;
  shareCount: number;
  playCount: number;
  commentCount: number;
}

export interface QualifiedLead {
  username: string;
  profileUrl: string;
  followerCount: number;
  videoViews: number;
  videoLikes: number;
  engagementRate: number;
  videoUrl: string;
  soundName: string;
  soundUrl: string;
}

// Default filter values (can be overridden via Discord commands)
export const DEFAULT_FILTERS = {
  maxVideoAgeDays: 16,
  maxFollowers: 200000,
  minFollowers: 900,
  minViews: 25000,
  minEngagement: 4,
  highPriorityThreshold: 15,
};

export interface FilterSettings {
  maxVideoAgeDays: number;
  maxFollowers: number;
  minFollowers: number;
  minViews: number;
  minEngagement: number;
  highPriorityThreshold: number;
}

// Male-coded bio keywords - skip if any match
const MALE_BIO_KEYWORDS = [
  'he/him', 'he / him',
  'dad', 'father', 'husband', 
  'boy', 'bro', 'king', 'alpha',
  'mens', 'guy', 'male'
];

// Male-coded username patterns - skip if username contains
const MALE_USERNAME_PATTERNS = [
  'dad', 'bro', 'king', 'mr', 'sir', 'man', 'guy', 'boy', 'male'
];

function hasMaleKeywords(bio: string | undefined, nickname: string | undefined): boolean {
  const bioLower = (bio || '').toLowerCase();
  const nicknameLower = (nickname || '').toLowerCase();
  const combined = bioLower + ' ' + nicknameLower;
  
  for (const keyword of MALE_BIO_KEYWORDS) {
    if (combined.includes(keyword)) {
      return true;
    }
  }
  return false;
}

function hasMaleUsernamePattern(username: string): boolean {
  const usernameLower = username.toLowerCase();
  for (const pattern of MALE_USERNAME_PATTERNS) {
    if (usernameLower.includes(pattern)) {
      return true;
    }
  }
  return false;
}

export function extractSoundIdFromUrl(url: string): string | null {
  // Remove query parameters first
  const cleanUrl = url.split('?')[0];
  
  const patterns = [
    /music\/[^\/]+-(\d+)$/,      // music/name-1234567890
    /music\/(\d+)$/,              // music/1234567890
    /sound\/(\d+)/,               // sound/1234567890
    /-(\d{10,})(?:\?|$)/,         // fallback: find long number at end
  ];

  for (const pattern of patterns) {
    const match = cleanUrl.match(pattern);
    if (match) {
      return match[1];
    }
  }
  
  // Last resort: find any 10+ digit number in the URL
  const numberMatch = url.match(/(\d{10,})/);
  if (numberMatch) {
    return numberMatch[1];
  }

  return null;
}

export async function scrapeVideosBySound(soundUrl: string): Promise<TikTokVideo[]> {
  const apiToken = process.env.APIFY_API_TOKEN;
  
  if (!apiToken) {
    console.error("APIFY_API_TOKEN is not set");
    return [];
  }

  const client = new ApifyClient({ token: apiToken });

  try {
    const run = await client.actor("clockworks/tiktok-sound-scraper").call({
      musics: [soundUrl],
      resultsPerPage: 50,
    });

    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    return items as unknown as TikTokVideo[];
  } catch (error) {
    console.error("Error scraping TikTok videos:", error);
    return [];
  }
}

export function filterAndRankLeads(
  videos: TikTokVideo[],
  soundName: string,
  soundUrl: string,
  postedCreators: Set<string>,
  filters: FilterSettings = DEFAULT_FILTERS
): QualifiedLead[] {
  const maxAgeMs = filters.maxVideoAgeDays * 24 * 60 * 60 * 1000;
  const maxAgeDate = Date.now() - maxAgeMs;
  const qualifiedLeads: QualifiedLead[] = [];

  for (const video of videos) {
    const videoTimestamp = video.createTime * 1000;
    
    if (videoTimestamp < maxAgeDate) {
      continue;
    }

    const followerCount = video.authorMeta?.fans || 0;
    const videoViews = video.playCount || 0;
    const videoLikes = video.diggCount || 0;
    const engagementRate = videoViews > 0 ? (videoLikes / videoViews) * 100 : 0;
    const username = video.authorMeta?.name || "";
    const bio = video.authorMeta?.signature;
    const nickname = video.authorMeta?.nickName;

    if (postedCreators.has(username)) {
      continue;
    }

    // Skip male-coded usernames
    if (hasMaleUsernamePattern(username)) {
      continue;
    }

    // Skip male-coded bios/nicknames
    if (hasMaleKeywords(bio, nickname)) {
      continue;
    }

    if (followerCount >= filters.maxFollowers) {
      continue;
    }

    if (followerCount < filters.minFollowers) {
      continue;
    }

    if (videoViews < filters.minViews) {
      continue;
    }

    if (engagementRate < filters.minEngagement) {
      continue;
    }

    qualifiedLeads.push({
      username,
      profileUrl: `https://www.tiktok.com/@${username}`,
      followerCount,
      videoViews,
      videoLikes,
      engagementRate,
      videoUrl: video.webVideoUrl || `https://www.tiktok.com/@${username}/video/${video.id}`,
      soundName: soundName || video.musicMeta?.musicName || "Unknown Sound",
      soundUrl,
    });
  }

  qualifiedLeads.sort((a, b) => b.engagementRate - a.engagementRate);

  return qualifiedLeads;
}

export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + "M";
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + "K";
  }
  return num.toLocaleString();
}
