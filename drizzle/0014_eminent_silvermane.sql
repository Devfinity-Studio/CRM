CREATE TYPE "public"."devcrm_stock_movement_type" AS ENUM('INVOICE_FULFILLMENT', 'RESTOCK', 'ADJUSTMENT', 'RETURN');--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_action" ADD VALUE 'DISPATCH_WEBHOOK';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_action" ADD VALUE 'ADJUST_INVENTORY';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_trigger" ADD VALUE 'DEAL_STAGE_CHANGED';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_trigger" ADD VALUE 'DEAL_WON';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_trigger" ADD VALUE 'INVOICE_CREATED';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_trigger" ADD VALUE 'INVOICE_PAID';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_trigger" ADD VALUE 'INVENTORY_LOW_STOCK';--> statement-breakpoint
ALTER TYPE "public"."devcrm_automation_trigger" ADD VALUE 'QUOTE_ACCEPTED';--> statement-breakpoint
ALTER TYPE "public"."devcrm_invoice_status" ADD VALUE 'VIEWED' BEFORE 'PAID';--> statement-breakpoint
ALTER TYPE "public"."devcrm_invoice_status" ADD VALUE 'PARTIALLY_PAID' BEFORE 'PAID';--> statement-breakpoint
ALTER TYPE "public"."devcrm_invoice_status" ADD VALUE 'VOID' BEFORE 'CANCELLED';--> statement-breakpoint
ALTER TYPE "public"."devcrm_invoice_status" ADD VALUE 'CREDIT_NOTE_ISSUED' BEFORE 'CANCELLED';--> statement-breakpoint
CREATE TABLE "devcrm_deal_product" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"dealId" varchar(255) NOT NULL,
	"productId" varchar(255) NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unitPrice" integer NOT NULL,
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_payment_webhook_event" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"gateway" varchar(50) NOT NULL,
	"eventId" varchar(255) NOT NULL,
	"eventType" varchar(100) NOT NULL,
	"organizationId" varchar(255),
	"payload" text NOT NULL,
	"status" varchar(50) DEFAULT 'PROCESSED' NOT NULL,
	"processedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_stock_movement" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"productId" varchar(255) NOT NULL,
	"invoiceId" varchar(255),
	"type" "devcrm_stock_movement_type" DEFAULT 'INVOICE_FULFILLMENT' NOT NULL,
	"quantity" integer NOT NULL,
	"previousStock" integer NOT NULL,
	"newStock" integer NOT NULL,
	"reason" text,
	"performedByUserId" varchar(255),
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_system_audit_log" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"actorId" varchar(255) NOT NULL,
	"actorEmail" varchar(255) NOT NULL,
	"action" varchar(100) NOT NULL,
	"targetType" varchar(50),
	"targetId" varchar(255),
	"metadata" text,
	"ipAddress" varchar(100),
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_tenant_attribution" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"source" varchar(100) DEFAULT 'direct' NOT NULL,
	"feature" varchar(100),
	"vertical" varchar(100),
	"campaign" varchar(100),
	"medium" varchar(100),
	"referrer" text,
	"landingPath" text,
	"createdAt" timestamp with time zone NOT NULL,
	CONSTRAINT "devcrm_tenant_attribution_organizationId_unique" UNIQUE("organizationId")
);
--> statement-breakpoint
CREATE TABLE "devcrm_tenant_override" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"featureOverrides" text,
	"quotaOverrides" text,
	"createdAt" timestamp with time zone NOT NULL,
	"updatedAt" timestamp with time zone,
	CONSTRAINT "devcrm_tenant_override_organizationId_unique" UNIQUE("organizationId")
);
--> statement-breakpoint
ALTER TABLE "devcrm_company" ALTER COLUMN "businessPan" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "devcrm_contact" ALTER COLUMN "pan" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "devcrm_contact" ALTER COLUMN "aadhaar" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "devcrm_contact" ALTER COLUMN "passport" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "devcrm_api_key" ADD COLUMN "scopes" jsonb DEFAULT '["leads:write","contacts:read","invoices:read"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_api_key" ADD COLUMN "lastUsedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devcrm_automation_log" ADD COLUMN "status" varchar(50) DEFAULT 'SUCCESS' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_automation_log" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "devcrm_automation_rule" ADD COLUMN "conditions" jsonb;--> statement-breakpoint
ALTER TABLE "devcrm_client_subscription" ADD COLUMN "lastRenewalDate" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devcrm_client_subscription" ADD COLUMN "failedAttempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_client_subscription" ADD COLUMN "dunningStatus" varchar(50) DEFAULT 'NONE' NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_client_subscription" ADD COLUMN "dunningAlertSentAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devcrm_global_settings" ADD COLUMN "featureFlags" text;--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "paymentLinkUrl" text;--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "viewedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "creditNoteNumber" varchar(100);--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "creditNoteReason" text;--> statement-breakpoint
ALTER TABLE "devcrm_invoice" ADD COLUMN "fulfilledAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devcrm_organization_member" ADD COLUMN "permissions" text;--> statement-breakpoint
ALTER TABLE "devcrm_organization" ADD COLUMN "customDomain" varchar(255);--> statement-breakpoint
ALTER TABLE "devcrm_organization" ADD COLUMN "customDomainVerified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_organization" ADD COLUMN "customDomainCname" varchar(255);--> statement-breakpoint
ALTER TABLE "devcrm_organization" ADD COLUMN "planId" varchar(255);--> statement-breakpoint
ALTER TABLE "devcrm_product" ADD COLUMN "reservedQuantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "dealId" varchar(255);--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "signedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "signerIp" varchar(100);--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "signerEmail" varchar(255);--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD COLUMN "taxDetails" jsonb;--> statement-breakpoint
ALTER TABLE "devcrm_user" ADD COLUMN "isActive" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "devcrm_deal_product" ADD CONSTRAINT "devcrm_deal_product_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_deal_product" ADD CONSTRAINT "devcrm_deal_product_dealId_devcrm_deal_id_fk" FOREIGN KEY ("dealId") REFERENCES "public"."devcrm_deal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_deal_product" ADD CONSTRAINT "devcrm_deal_product_productId_devcrm_product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."devcrm_product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_stock_movement" ADD CONSTRAINT "devcrm_stock_movement_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_stock_movement" ADD CONSTRAINT "devcrm_stock_movement_productId_devcrm_product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."devcrm_product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_stock_movement" ADD CONSTRAINT "devcrm_stock_movement_invoiceId_devcrm_invoice_id_fk" FOREIGN KEY ("invoiceId") REFERENCES "public"."devcrm_invoice"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_stock_movement" ADD CONSTRAINT "devcrm_stock_movement_performedByUserId_devcrm_user_id_fk" FOREIGN KEY ("performedByUserId") REFERENCES "public"."devcrm_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_system_audit_log" ADD CONSTRAINT "devcrm_system_audit_log_actorId_devcrm_user_id_fk" FOREIGN KEY ("actorId") REFERENCES "public"."devcrm_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_tenant_attribution" ADD CONSTRAINT "devcrm_tenant_attribution_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_tenant_override" ADD CONSTRAINT "devcrm_tenant_override_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_webhook_event_gateway_event_idx" ON "devcrm_payment_webhook_event" USING btree ("gateway","eventId");--> statement-breakpoint
CREATE INDEX "audit_actor_idx" ON "devcrm_system_audit_log" USING btree ("actorId");--> statement-breakpoint
CREATE INDEX "audit_action_idx" ON "devcrm_system_audit_log" USING btree ("action");--> statement-breakpoint
CREATE INDEX "audit_target_idx" ON "devcrm_system_audit_log" USING btree ("targetId");--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "devcrm_system_audit_log" USING btree ("createdAt");--> statement-breakpoint
ALTER TABLE "devcrm_quote" ADD CONSTRAINT "devcrm_quote_dealId_devcrm_deal_id_fk" FOREIGN KEY ("dealId") REFERENCES "public"."devcrm_deal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_organization" ADD CONSTRAINT "devcrm_organization_customDomain_unique" UNIQUE("customDomain");