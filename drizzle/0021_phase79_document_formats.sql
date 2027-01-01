CREATE TABLE "devcrm_document_format" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"documentType" varchar(20) DEFAULT 'INVOICE' NOT NULL,
	"builderMode" varchar(30) DEFAULT 'TEMPLATE' NOT NULL,
	"templateKey" varchar(100) DEFAULT 'classic_indigo',
	"isDefault" boolean DEFAULT false NOT NULL,
	"htmlContent" text,
	"headerImageUrl" text,
	"footerImageUrl" text,
	"backgroundImageUrl" text,
	"blocksConfig" jsonb,
	"fieldMappings" jsonb,
	"styleConfig" jsonb,
	"createdAt" timestamp with time zone NOT NULL,
	"updatedAt" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "devcrm_document_format" ADD CONSTRAINT "devcrm_document_format_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_format_org_type_idx" ON "devcrm_document_format" USING btree ("organizationId","documentType");