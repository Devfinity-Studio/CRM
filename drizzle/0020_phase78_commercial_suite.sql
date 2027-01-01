CREATE TABLE "devcrm_delivery_challan" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"companyId" varchar(255),
	"invoiceId" varchar(255),
	"challanNumber" varchar(100) NOT NULL,
	"vehicleNumber" varchar(100),
	"transporterName" varchar(255),
	"dispatchAddress" text,
	"lineItems" jsonb NOT NULL,
	"notes" text,
	"status" varchar(40) DEFAULT 'DRAFT' NOT NULL,
	"dispatchedAt" timestamp with time zone,
	"deliveredAt" timestamp with time zone,
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_product_catalogue" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"productIds" jsonb NOT NULL,
	"isPublic" boolean DEFAULT true NOT NULL,
	"themeColor" varchar(30) DEFAULT '#0A84FF' NOT NULL,
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_proforma_invoice" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"companyId" varchar(255),
	"proformaNumber" varchar(100) NOT NULL,
	"title" varchar(255) NOT NULL,
	"lineItems" jsonb NOT NULL,
	"subtotal" integer DEFAULT 0 NOT NULL,
	"taxPercent" integer DEFAULT 0 NOT NULL,
	"taxAmount" integer DEFAULT 0 NOT NULL,
	"totalAmount" integer DEFAULT 0 NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"notes" text,
	"validUntil" timestamp with time zone,
	"status" varchar(40) DEFAULT 'DRAFT' NOT NULL,
	"convertedInvoiceId" varchar(255),
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devcrm_reminder" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"companyId" varchar(255),
	"invoiceId" varchar(255),
	"title" varchar(255) NOT NULL,
	"reminderType" varchar(40) DEFAULT 'PAYMENT' NOT NULL,
	"dueAt" timestamp with time zone NOT NULL,
	"channel" varchar(30) DEFAULT 'EMAIL' NOT NULL,
	"status" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"recipientEmail" varchar(255),
	"notes" text,
	"sentAt" timestamp with time zone,
	"createdAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devcrm_delivery_challan" ADD CONSTRAINT "devcrm_delivery_challan_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_delivery_challan" ADD CONSTRAINT "devcrm_delivery_challan_companyId_devcrm_company_id_fk" FOREIGN KEY ("companyId") REFERENCES "public"."devcrm_company"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_delivery_challan" ADD CONSTRAINT "devcrm_delivery_challan_invoiceId_devcrm_invoice_id_fk" FOREIGN KEY ("invoiceId") REFERENCES "public"."devcrm_invoice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_product_catalogue" ADD CONSTRAINT "devcrm_product_catalogue_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_proforma_invoice" ADD CONSTRAINT "devcrm_proforma_invoice_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_proforma_invoice" ADD CONSTRAINT "devcrm_proforma_invoice_companyId_devcrm_company_id_fk" FOREIGN KEY ("companyId") REFERENCES "public"."devcrm_company"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_reminder" ADD CONSTRAINT "devcrm_reminder_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_reminder" ADD CONSTRAINT "devcrm_reminder_companyId_devcrm_company_id_fk" FOREIGN KEY ("companyId") REFERENCES "public"."devcrm_company"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devcrm_reminder" ADD CONSTRAINT "devcrm_reminder_invoiceId_devcrm_invoice_id_fk" FOREIGN KEY ("invoiceId") REFERENCES "public"."devcrm_invoice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challan_org_created_idx" ON "devcrm_delivery_challan" USING btree ("organizationId","createdAt");--> statement-breakpoint
CREATE INDEX "catalogue_org_idx" ON "devcrm_product_catalogue" USING btree ("organizationId");--> statement-breakpoint
CREATE INDEX "proforma_org_created_idx" ON "devcrm_proforma_invoice" USING btree ("organizationId","createdAt");--> statement-breakpoint
CREATE INDEX "reminder_org_due_idx" ON "devcrm_reminder" USING btree ("organizationId","dueAt");