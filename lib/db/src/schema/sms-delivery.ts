import { pgTable, serial, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const smsDeliveryReportsTable = pgTable("sms_delivery_reports", {
  id: serial("id").primaryKey(),
  messageId: text("message_id"),
  phone: text("phone"),
  status: text("status"),
  reason: text("reason"),
  rawPayload: jsonb("raw_payload"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
