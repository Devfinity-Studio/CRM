CREATE TABLE "devcrm_email_template" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"key" varchar(120) NOT NULL,
	"name" varchar(255) NOT NULL,
	"subject" varchar(500) NOT NULL,
	"bodyHtml" text NOT NULL,
	"variables" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"updatedAt" timestamp with time zone NOT NULL,
	CONSTRAINT "devcrm_email_template_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "devcrm_system_config" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"key" varchar(120) NOT NULL,
	"value" jsonb NOT NULL,
	"valueType" varchar(30) DEFAULT 'string' NOT NULL,
	"category" varchar(60) DEFAULT 'general' NOT NULL,
	"description" text,
	"updatedAt" timestamp with time zone NOT NULL,
	"updatedBy" varchar(255),
	CONSTRAINT "devcrm_system_config_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "devcrm_tax_rule" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"countryCode" varchar(10) NOT NULL,
	"stateCode" varchar(20),
	"taxType" varchar(40) NOT NULL,
	"rate_percent" double precision NOT NULL,
	"splitConfig" jsonb,
	"isActive" boolean DEFAULT true NOT NULL,
	"effectiveFrom" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devcrm_global_settings" ADD COLUMN "rolloutConfig" jsonb;--> statement-breakpoint
CREATE INDEX "tax_rule_country_state_idx" ON "devcrm_tax_rule" USING btree ("countryCode","stateCode");