CREATE TYPE "public"."recurrence_unit" AS ENUM('week', 'month', 'year');--> statement-breakpoint
CREATE TABLE "recurrences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"to_account_id" uuid,
	"kind" "transaction_kind" NOT NULL,
	"category_id" uuid,
	"amount" bigint NOT NULL,
	"note" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"unit" "recurrence_unit" NOT NULL,
	"every" integer DEFAULT 1 NOT NULL,
	"start_on" date NOT NULL,
	"next_index" integer NOT NULL,
	"next_on" date NOT NULL,
	"end_on" date,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurrences_amount_positive" CHECK ("recurrences"."amount" > 0),
	CONSTRAINT "recurrences_every_positive" CHECK ("recurrences"."every" > 0),
	CONSTRAINT "recurrences_transfer_target" CHECK (("recurrences"."kind" = 'transfer') = ("recurrences"."to_account_id" is not null) and "recurrences"."to_account_id" is distinct from "recurrences"."account_id"),
	CONSTRAINT "recurrences_transfer_bare" CHECK ("recurrences"."kind" <> 'transfer' or ("recurrences"."category_id" is null and cardinality("recurrences"."tags") = 0))
);
--> statement-breakpoint
ALTER TABLE "recurrences" ADD CONSTRAINT "recurrences_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrences" ADD CONSTRAINT "recurrences_to_account_id_accounts_id_fk" FOREIGN KEY ("to_account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrences" ADD CONSTRAINT "recurrences_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrences" ADD CONSTRAINT "recurrences_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recurrences_account_idx" ON "recurrences" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "recurrences_next_idx" ON "recurrences" USING btree ("next_on");