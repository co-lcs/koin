ALTER TYPE "public"."transaction_kind" ADD VALUE 'settlement';--> statement-breakpoint
CREATE TABLE "transaction_shares" (
	"transaction_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "transaction_shares_transaction_id_user_id_pk" PRIMARY KEY("transaction_id","user_id"),
	CONSTRAINT "transaction_shares_amount" CHECK ("transaction_shares"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "account_members" ADD COLUMN "share_percent" integer;--> statement-breakpoint
ALTER TABLE "recurrences" ADD COLUMN "solo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "counterparty_id" uuid;--> statement-breakpoint
ALTER TABLE "transaction_shares" ADD CONSTRAINT "transaction_shares_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_shares" ADD CONSTRAINT "transaction_shares_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_shares_user_idx" ON "transaction_shares" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_counterparty_id_users_id_fk" FOREIGN KEY ("counterparty_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_members" ADD CONSTRAINT "account_members_share_percent" CHECK ("account_members"."share_percent" is null or "account_members"."share_percent" between 0 and 100);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_settlement_shape" CHECK (("transactions"."kind" = 'settlement') = ("transactions"."counterparty_id" is not null)
				and ("transactions"."kind" <> 'settlement' or (cardinality("transactions"."tags") = 0 and "transactions"."category_id" is null)));