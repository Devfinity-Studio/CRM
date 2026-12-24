CREATE TYPE "public"."tenant_payment_gateway_provider" AS ENUM('RAZORPAY', 'STRIPE');--> statement-breakpoint
CREATE TABLE "devcrm_tenant_payment_gateway" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"provider" "tenant_payment_gateway_provider" NOT NULL,
	"publicKey" varchar(255) NOT NULL,
	"encryptedSecretKey" text NOT NULL,
	"encryptedWebhookSecret" text NOT NULL,
	"isActive" boolean DEFAULT false NOT NULL,
	"isTestMode" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone NOT NULL,
	"updatedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devcrm_tenant_payment_gateway" ADD CONSTRAINT "devcrm_tenant_payment_gateway_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_payment_gateway_org_provider_idx" ON "devcrm_tenant_payment_gateway" USING btree ("organizationId","provider");