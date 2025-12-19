import { sounds, leads, botSettings, blockedCreators, type Sound, type InsertSound, type Lead, type InsertLead, type BotSetting, type InsertBotSetting, type BlockedCreator, type InsertBlockedCreator } from "@shared/schema";
import { db } from "./db";
import { eq, desc, gte, sql, count } from "drizzle-orm";

export interface IStorage {
  addSound(sound: InsertSound): Promise<Sound>;
  getActiveSounds(): Promise<Sound[]>;
  getSoundById(id: number): Promise<Sound | undefined>;
  getSoundBySoundId(soundId: string): Promise<Sound | undefined>;
  deactivateSound(id: number): Promise<Sound | undefined>;
  deactivateSoundBySoundId(soundId: string): Promise<Sound | undefined>;
  reactivateSound(id: number): Promise<Sound | undefined>;
  reactivateSoundBySoundId(soundId: string, newSoundUrl?: string): Promise<Sound | undefined>;
  updateSoundName(id: number, soundName: string): Promise<Sound | undefined>;
  
  addLead(lead: InsertLead): Promise<Lead>;
  getLeadByUsername(username: string): Promise<Lead | undefined>;
  getLeadsBySound(soundId: number): Promise<Lead[]>;
  getAllLeads(): Promise<Lead[]>;
  isCreatorAlreadyPosted(username: string): Promise<boolean>;
  getLeadsSince(since: Date): Promise<Lead[]>;
  getLeadsCountBySound(): Promise<Array<{ soundId: number; soundName: string | null; count: number; avgEngagement: number }>>;
  
  getSetting(key: string): Promise<string | undefined>;
  setSetting(key: string, value: string): Promise<BotSetting>;
  
  blockCreator(username: string, reason?: string): Promise<BlockedCreator>;
  unblockCreator(username: string): Promise<boolean>;
  getBlockedCreators(): Promise<BlockedCreator[]>;
  isCreatorBlocked(username: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  async addSound(insertSound: InsertSound): Promise<Sound> {
    const [sound] = await db
      .insert(sounds)
      .values(insertSound)
      .returning();
    return sound;
  }

  async getActiveSounds(): Promise<Sound[]> {
    return await db
      .select()
      .from(sounds)
      .where(eq(sounds.active, true))
      .orderBy(desc(sounds.createdAt));
  }

  async getSoundById(id: number): Promise<Sound | undefined> {
    const [sound] = await db.select().from(sounds).where(eq(sounds.id, id));
    return sound || undefined;
  }

  async getSoundBySoundId(soundId: string): Promise<Sound | undefined> {
    const [sound] = await db.select().from(sounds).where(eq(sounds.soundId, soundId));
    return sound || undefined;
  }

  async deactivateSound(id: number): Promise<Sound | undefined> {
    const [sound] = await db
      .update(sounds)
      .set({ active: false })
      .where(eq(sounds.id, id))
      .returning();
    return sound || undefined;
  }

  async deactivateSoundBySoundId(soundId: string): Promise<Sound | undefined> {
    const [sound] = await db
      .update(sounds)
      .set({ active: false })
      .where(eq(sounds.soundId, soundId))
      .returning();
    return sound || undefined;
  }

  async reactivateSound(id: number): Promise<Sound | undefined> {
    const [sound] = await db
      .update(sounds)
      .set({ active: true })
      .where(eq(sounds.id, id))
      .returning();
    return sound || undefined;
  }

  async reactivateSoundBySoundId(soundId: string, newSoundUrl?: string): Promise<Sound | undefined> {
    const updateData: { active: boolean; soundUrl?: string } = { active: true };
    if (newSoundUrl) {
      updateData.soundUrl = newSoundUrl;
    }
    const [sound] = await db
      .update(sounds)
      .set(updateData)
      .where(eq(sounds.soundId, soundId))
      .returning();
    return sound || undefined;
  }

  async updateSoundName(id: number, soundName: string): Promise<Sound | undefined> {
    const [sound] = await db
      .update(sounds)
      .set({ soundName })
      .where(eq(sounds.id, id))
      .returning();
    return sound || undefined;
  }

  async addLead(insertLead: InsertLead): Promise<Lead> {
    const [lead] = await db
      .insert(leads)
      .values(insertLead)
      .returning();
    return lead;
  }

  async getLeadByUsername(username: string): Promise<Lead | undefined> {
    const [lead] = await db.select().from(leads).where(eq(leads.username, username));
    return lead || undefined;
  }

  async getLeadsBySound(soundId: number): Promise<Lead[]> {
    return await db
      .select()
      .from(leads)
      .where(eq(leads.soundId, soundId))
      .orderBy(desc(leads.postedAt));
  }

  async getAllLeads(): Promise<Lead[]> {
    return await db.select().from(leads).orderBy(desc(leads.postedAt));
  }

  async isCreatorAlreadyPosted(username: string): Promise<boolean> {
    const lead = await this.getLeadByUsername(username);
    return !!lead;
  }

  async getLeadsSince(since: Date): Promise<Lead[]> {
    return await db
      .select()
      .from(leads)
      .where(gte(leads.postedAt, since))
      .orderBy(desc(leads.postedAt));
  }

  async getLeadsCountBySound(): Promise<Array<{ soundId: number; soundName: string | null; count: number; avgEngagement: number }>> {
    const results = await db
      .select({
        soundId: leads.soundId,
        soundName: sounds.soundName,
        count: count(leads.id),
        avgEngagement: sql<number>`COALESCE(AVG(CAST(${leads.engagementRate} AS DECIMAL)), 0)`,
      })
      .from(leads)
      .leftJoin(sounds, eq(leads.soundId, sounds.id))
      .groupBy(leads.soundId, sounds.soundName)
      .orderBy(desc(count(leads.id)));
    
    return results.map(r => ({
      soundId: r.soundId,
      soundName: r.soundName,
      count: Number(r.count),
      avgEngagement: Number(r.avgEngagement),
    }));
  }

  async getSetting(key: string): Promise<string | undefined> {
    const [setting] = await db.select().from(botSettings).where(eq(botSettings.key, key));
    return setting?.value;
  }

  async setSetting(key: string, value: string): Promise<BotSetting> {
    const existing = await db.select().from(botSettings).where(eq(botSettings.key, key));
    
    if (existing.length > 0) {
      const [updated] = await db
        .update(botSettings)
        .set({ value, updatedAt: new Date() })
        .where(eq(botSettings.key, key))
        .returning();
      return updated;
    } else {
      const [created] = await db
        .insert(botSettings)
        .values({ key, value })
        .returning();
      return created;
    }
  }

  async blockCreator(username: string, reason?: string): Promise<BlockedCreator> {
    const cleanUsername = username.replace(/^@/, '').toLowerCase();
    const [blocked] = await db
      .insert(blockedCreators)
      .values({ username: cleanUsername, reason })
      .onConflictDoUpdate({
        target: blockedCreators.username,
        set: { reason, blockedAt: new Date() }
      })
      .returning();
    return blocked;
  }

  async unblockCreator(username: string): Promise<boolean> {
    const cleanUsername = username.replace(/^@/, '').toLowerCase();
    const result = await db
      .delete(blockedCreators)
      .where(eq(blockedCreators.username, cleanUsername))
      .returning();
    return result.length > 0;
  }

  async getBlockedCreators(): Promise<BlockedCreator[]> {
    return await db
      .select()
      .from(blockedCreators)
      .orderBy(desc(blockedCreators.blockedAt));
  }

  async isCreatorBlocked(username: string): Promise<boolean> {
    const cleanUsername = username.replace(/^@/, '').toLowerCase();
    const [blocked] = await db
      .select()
      .from(blockedCreators)
      .where(eq(blockedCreators.username, cleanUsername));
    return !!blocked;
  }
}

export const storage = new DatabaseStorage();
