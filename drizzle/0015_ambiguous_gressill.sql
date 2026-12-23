CREATE TABLE "devcrm_outbox_job" (
	"id" varchar(255) PRIMARY KEY NOT NULL,
	"organizationId" varchar(255) NOT NULL,
	"jobType" varchar(50) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" varchar(50) DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"maxAttempts" integer DEFAULT 5 NOT NULL,
	"nextRetryAt" timestamp with time zone NOT NULL,
	"lastError" text,
	"createdAt" timestamp with time zone NOT NULL,
	"updatedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devcrm_outbox_job" ADD CONSTRAINT "devcrm_outbox_job_organizationId_devcrm_organization_id_fk" FOREIGN KEY ("organizationId") REFERENCES "public"."devcrm_organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outbox_status_retry_idx" ON "devcrm_outbox_job" USING btree ("status","nextRetryAt");--> statement-breakpoint
CREATE INDEX "outbox_org_status_idx" ON "devcrm_outbox_job" USING btree ("organizationId","status");--> statement-breakpoint
CREATE INDEX "contact_org_created_idx" ON "devcrm_contact" USING btree ("organizationId","createdAt");--> statement-breakpoint
CREATE INDEX "deal_org_status_created_idx" ON "devcrm_deal" USING btree ("organizationId","status","createdAt");--> statement-breakpoint
CREATE INDEX "deal_org_stage_idx" ON "devcrm_deal" USING btree ("organizationId","stageId");--> statement-breakpoint
CREATE INDEX "invoice_org_status_created_idx" ON "devcrm_invoice" USING btree ("organizationId","status","createdAt");--> statement-breakpoint
CREATE INDEX "invoice_org_due_idx" ON "devcrm_invoice" USING btree ("organizationId","dueDate");--> statement-breakpoint
CREATE INDEX "quote_org_status_created_idx" ON "devcrm_quote" USING btree ("organizationId","status","createdAt");--> statement-breakpoint
CREATE INDEX "quote_org_due_idx" ON "devcrm_quote" USING btree ("organizationId","dueDate");