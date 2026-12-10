ALTER TYPE "public"."category_kind" ADD VALUE 'savings';--> statement-breakpoint
CREATE TABLE "budget_incomes" (
	"budget_key" text NOT NULL,
	"month" date NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "budget_incomes_budget_key_month_pk" PRIMARY KEY("budget_key","month"),
	CONSTRAINT "budget_incomes_amount" CHECK ("budget_incomes"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "envelope_allocations" (
	"category_id" uuid NOT NULL,
	"month" date NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "envelope_allocations_category_id_month_pk" PRIMARY KEY("category_id","month"),
	CONSTRAINT "envelope_allocations_amount" CHECK ("envelope_allocations"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "recurrences" DROP CONSTRAINT "recurrences_transfer_bare";--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_transfer_no_category";--> statement-breakpoint
ALTER TABLE "envelope_allocations" ADD CONSTRAINT "envelope_allocations_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrences" ADD CONSTRAINT "recurrences_transfer_no_tags" CHECK ("recurrences"."kind" <> 'transfer' or cardinality("recurrences"."tags") = 0);