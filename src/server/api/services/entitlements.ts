import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getSystemConfig } from "~/server/config/runtime-config";
import type * as schema from "~/server/db/schema";
import {
	globalSettings,
	organizations,
	subscriptionPlans,
	subscriptions,
	tenantOverrides,
} from "~/server/db/schema";

export type FeatureKey =
	| "hasDeals"
	| "hasTasks"
	| "hasInventory"
	| "hasSubscriptions"
	| "hasAutomations"
	| "hasCustomDomains"
	| "hasDataExport"
	| "hasWebhooks"
	| "hasApiKeys"
	| "hasQuotes"
	| "hasInvoicing"
	| "hasAiInsights"
	| "online_invoice_payments"
	| "accounting_reports";

export type QuotaKey =
	| "maxUsers"
	| "maxAdminSeats"
	| "maxMemberSeats"
	| "maxContacts"
	| "maxInvoicesPerMonth"
	| "maxAutomationsPerMonth"
	| "maxStorageMb";

export type ActionType = "read" | "create" | "update" | "delete" | "export";

export interface PermissionMatrix {
	[moduleName: string]: {
		read?: boolean;
		create?: boolean;
		update?: boolean;
		delete?: boolean;
		export?: boolean;
	};
}

export interface TenantEntitlements {
	features: Record<FeatureKey, boolean>;
	quotas: Record<QuotaKey, number>;
	planName: string;
	planCode: string;
}

export const DEFAULT_GLOBAL_FEATURE_FLAGS: Record<FeatureKey, boolean> = {
	hasDeals: true,
	hasTasks: true,
	hasInventory: true,
	hasSubscriptions: true,
	hasAutomations: true,
	hasCustomDomains: true,
	hasDataExport: true,
	hasWebhooks: true,
	hasApiKeys: true,
	hasQuotes: true,
	hasInvoicing: true,
	hasAiInsights: true,
	online_invoice_payments: true,
	accounting_reports: true,
};

const DEFAULT_STARTER_ENTITLEMENTS: TenantEntitlements = {
	features: {
		hasDeals: true,
		hasTasks: true,
		hasInventory: true,
		hasSubscriptions: false,
		hasAutomations: false,
		hasCustomDomains: false,
		hasDataExport: false,
		hasWebhooks: false,
		hasApiKeys: true,
		hasQuotes: true,
		hasInvoicing: true,
		hasAiInsights: false,
		online_invoice_payments: false,
		accounting_reports: true,
	},
	quotas: {
		maxUsers: 3,
		maxAdminSeats: 1,
		maxMemberSeats: 2,
		maxContacts: 500,
		maxInvoicesPerMonth: 50,
		maxAutomationsPerMonth: 100,
		maxStorageMb: 512,
	},
	planName: "Starter Tier",
	planCode: "starter",
};

export async function getGlobalFeatureFlags(
	db: PostgresJsDatabase<typeof schema>,
): Promise<Record<FeatureKey, boolean>> {
	try {
		if (db?.query?.globalSettings?.findFirst) {
			const settings = await db.query.globalSettings.findFirst({
				where: eq(globalSettings.id, "default"),
			});

			if (settings?.featureFlags) {
				const parsed = JSON.parse(settings.featureFlags) as Partial<
					Record<FeatureKey, boolean>
				>;
				return {
					...DEFAULT_GLOBAL_FEATURE_FLAGS,
					...parsed,
				};
			}
		}
	} catch (e) {
		console.error("[Entitlements] Failed to read global featureFlags:", e);
	}

	return { ...DEFAULT_GLOBAL_FEATURE_FLAGS };
}

export async function getTenantEntitlements(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
): Promise<TenantEntitlements> {
	// 1. Resolve Global Feature Flags first
	const globalFlags = await getGlobalFeatureFlags(db);

	const org = db?.query?.organizations?.findFirst
		? await db.query.organizations.findFirst({
				where: eq(organizations.id, organizationId),
			})
		: null;

	let baseEntitlements: TenantEntitlements = {
		...DEFAULT_STARTER_ENTITLEMENTS,
		features: { ...DEFAULT_STARTER_ENTITLEMENTS.features },
		quotas: { ...DEFAULT_STARTER_ENTITLEMENTS.quotas },
	};

	let planId = org?.planId;

	if (!planId && db?.query?.subscriptions?.findFirst) {
		const activeSub = await db.query.subscriptions.findFirst({
			where: and(
				eq(subscriptions.organizationId, organizationId),
				eq(subscriptions.status, "ACTIVE"),
			),
		});
		if (activeSub?.planId) {
			planId = activeSub.planId;
		}
	}

	if (planId && db?.query?.subscriptionPlans?.findFirst) {
		const plan = await db.query.subscriptionPlans.findFirst({
			where: eq(subscriptionPlans.id, planId),
		});

		if (plan) {
			const planAny = plan as Record<string, any>;
			const [quotaMap, featureMap] = await Promise.all([
				getSystemConfig<Record<string, Record<string, number>>>(
					db,
					"billing.plan_quota_limits",
					{},
				).catch(() => ({}) as Record<string, Record<string, number>>),
				getSystemConfig<Record<string, Record<string, boolean>>>(
					db,
					"billing.plan_feature_flags",
					{},
				).catch(() => ({}) as Record<string, Record<string, boolean>>),
			]);
			const savedQuotas = quotaMap[plan.id] ?? {};
			const savedFeatures = featureMap[plan.id] ?? {};

			const maxAdminSeats =
				savedQuotas.maxAdminSeats ?? planAny.maxAdminSeats ?? 1;
			const maxMemberSeats =
				savedQuotas.maxMemberSeats ??
				planAny.maxMemberSeats ??
				Math.max(0, (plan.maxUsers ?? 5) - maxAdminSeats);

			baseEntitlements = {
				features: {
					hasDeals: savedFeatures.hasDeals ?? planAny.hasDeals ?? true,
					hasTasks: savedFeatures.hasTasks ?? planAny.hasTasks ?? true,
					hasInventory:
						savedFeatures.hasInventory ?? planAny.hasInventory ?? true,
					hasSubscriptions:
						savedFeatures.hasSubscriptions ?? planAny.hasSubscriptions ?? true,
					hasAutomations:
						savedFeatures.hasAutomations ?? planAny.hasAutomations ?? true,
					hasCustomDomains:
						savedFeatures.hasCustomDomains ?? planAny.hasCustomDomains ?? false,
					hasDataExport:
						savedFeatures.hasDataExport ?? planAny.hasDataExport ?? false,
					hasWebhooks:
						savedFeatures.hasWebhooks ?? planAny.hasWebhooks ?? false,
					hasApiKeys: savedFeatures.hasApiKeys ?? planAny.hasApiKeys ?? true,
					hasQuotes: savedFeatures.hasQuotes ?? planAny.hasQuotes ?? true,
					hasInvoicing: true,
					hasAiInsights: false,
					online_invoice_payments:
						savedFeatures.online_invoice_payments ??
						planAny.online_invoice_payments ??
						(plan.priceMonthly > 0 || plan.priceYearly > 0),
					accounting_reports: planAny.accounting_reports ?? true,
				},
				quotas: {
					maxUsers: plan.maxUsers,
					maxAdminSeats,
					maxMemberSeats,
					maxContacts: plan.maxContacts,
					maxInvoicesPerMonth:
						savedQuotas.maxInvoicesPerMonth ??
						planAny.maxInvoicesPerMonth ??
						100,
					maxAutomationsPerMonth:
						savedQuotas.maxAutomationsPerMonth ??
						planAny.maxAutomationsPerMonth ??
						500,
					maxStorageMb:
						savedQuotas.maxStorageMb ?? planAny.maxStorageMb ?? 1024,
				},
				planName: plan.name,
				planCode: plan.code,
			};
		}
	}

	// 2. Apply Global Kill-Switch rule:
	// If a feature is globally false, it shuts down across all plans by default
	for (const key of Object.keys(globalFlags) as FeatureKey[]) {
		if (globalFlags[key] === false) {
			baseEntitlements.features[key] = false;
		}
	}

	// 3. Apply Tenant-Specific Overrides (Allows VIP bypass even if globally killed)
	const overrides = db?.query?.tenantOverrides?.findFirst
		? await db.query.tenantOverrides.findFirst({
				where: eq(tenantOverrides.organizationId, organizationId),
			})
		: null;

	if (overrides) {
		if (overrides.featureOverrides) {
			try {
				const featJson = JSON.parse(overrides.featureOverrides) as Partial<
					Record<FeatureKey, boolean>
				>;
				baseEntitlements.features = {
					...baseEntitlements.features,
					...featJson,
				};
			} catch (e) {
				console.error("[Entitlements] Failed to parse featureOverrides:", e);
			}
		}

		if (overrides.quotaOverrides) {
			try {
				const quotaJson = JSON.parse(overrides.quotaOverrides) as Partial<
					Record<QuotaKey, number>
				>;
				baseEntitlements.quotas = {
					...baseEntitlements.quotas,
					...quotaJson,
				};
			} catch (e) {
				console.error("[Entitlements] Failed to parse quotaOverrides:", e);
			}
		}
	}

	return baseEntitlements;
}

export async function checkFeatureAccess(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	feature: FeatureKey,
): Promise<boolean> {
	const entitlements = await getTenantEntitlements(db, organizationId);
	return entitlements.features[feature] === true;
}

export async function checkQuotaUsage(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	metric: QuotaKey,
	currentCount: number,
): Promise<{ allowed: boolean; limit: number; current: number }> {
	const entitlements = await getTenantEntitlements(db, organizationId);
	const limit = entitlements.quotas[metric] ?? 0;
	return {
		allowed: currentCount < limit,
		limit,
		current: currentCount,
	};
}

export function checkPermission(
	role: string,
	permissionsJson: string | null | undefined,
	module: string,
	action: ActionType,
): boolean {
	if (role === "OWNER" || role === "ADMIN" || role === "SUPER_ADMIN") {
		return true;
	}

	switch (role) {
		case "SALES_REP":
			if (["contacts", "clients", "deals", "quotes"].includes(module)) {
				return true;
			}
			if (["invoices", "inventory", "dashboard"].includes(module)) {
				return action === "read";
			}
			return false;

		case "ACCOUNTANT":
			if (
				[
					"invoices",
					"payments",
					"subscriptions",
					"statements",
					"taxes",
				].includes(module)
			) {
				return true;
			}
			if (["clients", "deals", "dashboard"].includes(module)) {
				return action === "read";
			}
			return false;

		case "INVENTORY_MANAGER":
			if (["inventory", "products"].includes(module)) {
				return true;
			}
			if (["invoices", "deals", "dashboard"].includes(module)) {
				return action === "read";
			}
			return false;

		case "VIEWER":
			return action === "read";

		case "MEMBER":
			if (["settings", "automations", "apiKeys", "webhooks"].includes(module)) {
				return action === "read";
			}
			return true;

		case "CUSTOM_ROLE":
			if (!permissionsJson) return false;
			try {
				const matrix = JSON.parse(permissionsJson) as PermissionMatrix;
				const modulePerms = matrix[module];
				return modulePerms ? !!modulePerms[action] : false;
			} catch {
				return false;
			}

		default:
			return false;
	}
}
