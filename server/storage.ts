import { sounds, leads, type Sound, type InsertSound, type Lead, type InsertLead } from "@shared/schema";
import { db } from "./db";
import { eq, and, desc } from "drizzle-orm";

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
}

export const storage = new DatabaseStorage();
