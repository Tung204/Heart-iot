ALTER TABLE "notification_preferences" ADD COLUMN "web_push_care_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Trước đây một công tắc gồm cả giờ nhắc: ai đang bật thì vẫn nhận nhắc chăm sóc như cũ.
UPDATE "notification_preferences" SET "web_push_care_enabled" = "web_push_enabled";
