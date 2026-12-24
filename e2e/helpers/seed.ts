import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import postgres from "postgres";

function loadEnvLocal() {
	if (process.env.DATABASE_URL) return;
	const envPath = path.resolve(process.cwd(), ".env");
	if (!fs.existsSync(envPath)) return;
	const content = fs.readFileSync(envPath, "utf8");
	for (const line of content.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;
		const eqIdx = trimmed.indexOf("=");
		if (eqIdx === -1) continue;
		const key = trimmed.slice(0, eqIdx).trim();
		let val = trimmed.slice(eqIdx + 1).trim();
		if (
			(val.startsWith('"') && val.endsWith('"')) ||
			(val.startsWith("'") && val.endsWith("'"))
		) {
			val = val.slice(1, -1);
		}
		if (!process.env[key]) {
			process.env[key] = val;
		}
	}
}

export const E2E_PASSWORD = "E2ePassword123!";

export const E2E_FIXTURES = {
	owner: {
		userId: "e2e-user-owner",
		email: "e2e-owner@devcrm.local",
		name: "E2E Tenant Owner",
		orgId: "e2e-org-main",
		orgSlug: "e2e-org-main",
		orgName: "E2E Acme Corp",
	},
	incomplete: {
		userId: "e2e-user-incomplete",
		email: "e2e-incomplete@devcrm.local",
		name: "E2E Incomplete User",
		orgId: "e2e-org-incomplete",
		orgSlug: "e2e-org-incomplete",
		orgName: "E2E Incomplete Org",
	},
	superadmin: {
		userId: "e2e-user-superadmin",
		email: "e2e-superadmin@devcrm.local",
		name: "E2E Super Admin",
	},
	pipelineId: "e2e-pipeline-1",
	stageLeadId: "e2e-stage-lead",
	productId: "e2e-product-1",
	productName: "E2E Enterprise License",
	draftInvoiceId: "e2e-invoice-draft",
} as const;

export function getDbClient() {
	loadEnvLocal();
	if (!process.env.DATABASE_URL) {
		throw new Error("DATABASE_URL is required for E2E seeding");
	}
	return postgres(process.env.DATABASE_URL);
}

export async function seedE2EData() {
	const sql = getDbClient();
	try {
		const passwordHash = await bcrypt.hash(E2E_PASSWORD, 10);
		const now = new Date();

		// 1. Clean up prior E2E records cleanly
		await sql`DELETE FROM devcrm_payment WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_invoice WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_quote WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_deal WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_contact WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_company WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_product WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;
		await sql`DELETE FROM devcrm_pipeline WHERE "organizationId" IN (${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.incomplete.orgId})`;

		// 2. Upsert E2E Users
		await sql`
			INSERT INTO devcrm_user (id, name, email, "passwordHash", system_role, "onboardingComplete", "hasSeenWelcome", "isActive", "createdAt")
			VALUES
				(${E2E_FIXTURES.owner.userId}, ${E2E_FIXTURES.owner.name}, ${E2E_FIXTURES.owner.email}, ${passwordHash}, 'USER', true, true, true, ${now}),
				(${E2E_FIXTURES.incomplete.userId}, ${E2E_FIXTURES.incomplete.name}, ${E2E_FIXTURES.incomplete.email}, ${passwordHash}, 'USER', false, false, true, ${now}),
				(${E2E_FIXTURES.superadmin.userId}, ${E2E_FIXTURES.superadmin.name}, ${E2E_FIXTURES.superadmin.email}, ${passwordHash}, 'SUPER_ADMIN', true, true, true, ${now})
			ON CONFLICT (id) DO UPDATE SET
				"passwordHash" = EXCLUDED."passwordHash",
				system_role = EXCLUDED.system_role,
				"onboardingComplete" = EXCLUDED."onboardingComplete",
				"hasSeenWelcome" = EXCLUDED."hasSeenWelcome",
				"isActive" = true
		`;

		// 3. Upsert E2E Organizations
		await sql`
			INSERT INTO devcrm_organization (id, name, slug, "isActive", currency, "createdAt")
			VALUES
				(${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.owner.orgName}, ${E2E_FIXTURES.owner.orgSlug}, true, 'USD', ${now}),
				(${E2E_FIXTURES.incomplete.orgId}, ${E2E_FIXTURES.incomplete.orgName}, ${E2E_FIXTURES.incomplete.orgSlug}, true, 'USD', ${now})
			ON CONFLICT (id) DO UPDATE SET
				"isActive" = true,
				name = EXCLUDED.name
		`;

		// 4. Upsert Organization Memberships
		await sql`
			INSERT INTO devcrm_organization_member (id, "organizationId", "userId", role, "createdAt")
			VALUES
				('e2e-mem-owner', ${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.owner.userId}, 'OWNER', ${now}),
				('e2e-mem-incomplete', ${E2E_FIXTURES.incomplete.orgId}, ${E2E_FIXTURES.incomplete.userId}, 'OWNER', ${now}),
				('e2e-mem-superadmin', ${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.superadmin.userId}, 'OWNER', ${now})
			ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role
		`;

		// 5. Pipeline & Stages for e2e-org-main
		await sql`
			INSERT INTO devcrm_pipeline (id, "organizationId", name, "isDefault", "createdAt")
			VALUES (${E2E_FIXTURES.pipelineId}, ${E2E_FIXTURES.owner.orgId}, 'Sales Pipeline', true, ${now})
			ON CONFLICT (id) DO NOTHING
		`;

		await sql`
			INSERT INTO devcrm_pipeline_stage (id, "pipelineId", name, "orderIndex", "winProbability", color)
			VALUES
				(${E2E_FIXTURES.stageLeadId}, ${E2E_FIXTURES.pipelineId}, 'Lead', 0, 20, '#3b82f6'),
				('e2e-stage-qualified', ${E2E_FIXTURES.pipelineId}, 'Qualified', 1, 50, '#8b5cf6'),
				('e2e-stage-won', ${E2E_FIXTURES.pipelineId}, 'Won', 2, 100, '#10b981')
			ON CONFLICT (id) DO NOTHING
		`;

		// 6. Product SKU for e2e-org-main
		await sql`
			INSERT INTO devcrm_product (id, "organizationId", name, sku, type, "unitPrice", "stockQuantity", "reservedQuantity", "isPublic", "createdAt")
			VALUES (${E2E_FIXTURES.productId}, ${E2E_FIXTURES.owner.orgId}, ${E2E_FIXTURES.productName}, 'E2E-SKU-001', 'PRODUCT', 50000, 100, 0, true, ${now})
			ON CONFLICT (id) DO UPDATE SET "unitPrice" = 50000, "stockQuantity" = 100
		`;

		// 7. Draft Invoice for security-guards.spec.ts
		await sql`
			INSERT INTO devcrm_invoice (
				id, "organizationId", "invoiceNumber", status, subtotal, "taxAmount",
				"totalAmount", "amountPaid", "balanceDue", "dueDate", "createdAt"
			)
			VALUES (
				${E2E_FIXTURES.draftInvoiceId},
				${E2E_FIXTURES.owner.orgId},
				'E2E-DRAFT-001',
				'DRAFT',
				10000,
				0,
				10000,
				0,
				10000,
				${new Date(Date.now() + 7 * 86400_000)},
				${now}
			)
			ON CONFLICT (id) DO UPDATE SET status = 'DRAFT'
		`;

		// 8. Ensure global maintenance mode is OFF before suite starts
		await sql`
			UPDATE devcrm_global_settings
			SET "maintenanceMode" = false, "updatedAt" = ${now}
		`;
	} finally {
		await sql.end();
	}
}

export async function setIncompleteUserOnboarded(value: boolean) {
	const sql = getDbClient();
	try {
		await sql`
			UPDATE devcrm_user
			SET "onboardingComplete" = ${value}, "hasSeenWelcome" = ${value}
			WHERE id = ${E2E_FIXTURES.incomplete.userId}
		`;
	} finally {
		await sql.end();
	}
}

export async function ensureMaintenanceModeOff() {
	const sql = getDbClient();
	try {
		await sql`
			UPDATE devcrm_global_settings
			SET "maintenanceMode" = false, "updatedAt" = ${new Date()}
		`;
	} finally {
		await sql.end();
	}
}
