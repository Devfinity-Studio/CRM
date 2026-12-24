CREATE TABLE "devcrm_exchange_rate" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"baseCurrency" varchar(3) NOT NULL,
	"quoteCurrency" varchar(3) NOT NULL,
	"rate" numeric(18, 6) NOT NULL,
	"provider" varchar(50) DEFAULT 'FRANKFURTER_V2' NOT NULL,
	"fetchedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devcrm_company" ADD COLUMN "defaultCurrency" varchar(3);--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "currency" varchar(3) DEFAULT 'INR' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "exchangeRate" numeric(18, 6) DEFAULT '1.000000' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "baseCurrencyTotal" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "devcrm_organization" ADD COLUMN "baseCurrency" varchar(3) DEFAULT 'INR' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_payment" ADD COLUMN "currency" varchar(3) DEFAULT 'INR' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_payment" ADD COLUMN "exchangeRate" numeric(18, 6) DEFAULT '1.000000' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_payment" ADD COLUMN "baseCurrencyTotal" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "currency" varchar(3) DEFAULT 'INR' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "exchangeRate" numeric(18, 6) DEFAULT '1.000000' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "baseCurrencyTotal" numeric(14, 2);--> statement-breakpoint
CREATE UNIQUE INDEX "exchange_rate_base_quote_idx" ON "devcrm_exchange_rate" USING btree ("baseCurrency","quoteCurrency");