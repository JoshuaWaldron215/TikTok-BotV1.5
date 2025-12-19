import { sql } from "drizzle-orm";
import { pgTable, text, varchar, boolean, timestamp, integer, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

export const sounds = pgTable("sounds", {
  id: serial("id").primaryKey(),
  soundId: text("sound_id").notNull().unique(),
  soundUrl: text("sound_url").notNull(),
  soundName: text("sound_name"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const soundsRelations = relations(sounds, ({ many }) => ({
  leads: many(leads),
}));

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  username: text("username").notNull(),
  profileUrl: text("profile_url").notNull(),
  soundId: integer("sound_id").notNull().references(() => sounds.id),
  followerCount: integer("follower_count"),
  videoViews: integer("video_views"),
  videoLikes: integer("video_likes"),
  engagementRate: text("engagement_rate"),
  videoUrl: text("video_url"),
  postedAt: timestamp("posted_at").notNull().defaultNow(),
});

export const leadsRelations = relations(leads, ({ one }) => ({
  sound: one(sounds, {
    fields: [leads.soundId],
    references: [sounds.id],
  }),
}));

export const botSettings = pgTable("bot_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const blockedCreators = pgTable("blocked_creators", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  reason: text("reason"),
  blockedAt: timestamp("blocked_at").notNull().defaultNow(),
});

export const insertSoundSchema = createInsertSchema(sounds).omit({
  id: true,
  createdAt: true,
});

export const insertLeadSchema = createInsertSchema(leads).omit({
  id: true,
  postedAt: true,
});

export const insertBotSettingSchema = createInsertSchema(botSettings).omit({
  id: true,
  updatedAt: true,
});

export const insertBlockedCreatorSchema = createInsertSchema(blockedCreators).omit({
  id: true,
  blockedAt: true,
});

export type InsertSound = z.infer<typeof insertSoundSchema>;
export type Sound = typeof sounds.$inferSelect;
export type InsertLead = z.infer<typeof insertLeadSchema>;
export type Lead = typeof leads.$inferSelect;
export type InsertBotSetting = z.infer<typeof insertBotSettingSchema>;
export type BotSetting = typeof botSettings.$inferSelect;
export type InsertBlockedCreator = z.infer<typeof insertBlockedCreatorSchema>;
export type BlockedCreator = typeof blockedCreators.$inferSelect;
