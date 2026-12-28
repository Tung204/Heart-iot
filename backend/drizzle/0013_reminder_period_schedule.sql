ALTER TABLE "care_reminder_periods" ADD COLUMN "times" jsonb;--> statement-breakpoint
ALTER TABLE "care_reminder_periods" ADD COLUMN "weekdays" jsonb;--> statement-breakpoint
UPDATE "care_reminder_periods" AS p SET "times" = r."times", "weekdays" = r."weekdays" FROM "care_reminders" AS r WHERE r."id" = p."reminder_id";
