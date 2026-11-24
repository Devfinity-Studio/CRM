import type { FeatureKey } from "~/server/api/services/entitlements";
import {
	evaluateFeatureFlagWithDetails,
	type TenantTargetingContext,
} from "~/lib/flags/configcat";

export type FeatureCategory =
	| "core"
	| "sales"
	| "finance"
	| "operations"
	| "automation"
	| "intelligence"
	| "platform";

export type OrgRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER" | "SUPER_ADMIN";

export interface FeatureResolutionContext {
	readonly organizationId: string;
	readonly userId?: string;
	readonly userEmail?: string;
	readonly userRole?: OrgRole | string | null;
	readonly planCode?: string;
	readonly dbOverrides?: Record<string, boolean>;
}

export interface FeatureResolutionResult {
	readonly featureKey: string;
	readonly isEnabled: boolean;
	readonly source: "CONFIGCAT" | "TENANT_OVERRIDE" | "REGISTRY_DEFAULT";
	readonly defaultEnabled: boolean;
}

export interface FeatureDefinition {
	key: FeatureKey | string;
	name: string;
	description: string;
	category: FeatureCategory;
	route: string;
	defaultEnabled: boolean;
	minRole?: OrgRole;
	iconName?: string;
}

export const FEATURE_REGISTRY: Record<string, FeatureDefinition> = {
	deals: {
		key: "deals",
		name: "Deals & Pipelines",
		description: "Visual sales pipeline management, Kanban board, and deal revenue forecasting.",
		category: "sales",
		route: "/deals",
		defaultEnabled: true,
		iconName: "Building2",
	},
	clients: {
		key: "clients",
		name: "Clients & Contacts",
		description: "Account tracking, customer contact directory, and CRM profiles.",
		category: "sales",
		route: "/clients",
		defaultEnabled: true,
		iconName: "Users",
	},
	invoicing: {
		key: "invoicing",
		name: "Multi-Currency Invoicing",
		description: "GST-compliant invoices, automated PDF generation, and customer payment links.",
		category: "finance",
		route: "/billing/invoices",
		defaultEnabled: true,
		iconName: "CreditCard",
	},
	quotes: {
		key: "quotes",
		name: "Estimates & Quotes",
		description: "Interactive quote approvals, e-signatures, and instant invoice conversions.",
		category: "finance",
		route: "/billing/quotes",
		defaultEnabled: true,
		iconName: "FileCheck2",
	},
	inventory: {
		key: "inventory",
		name: "Product & SKU Inventory",
		description: "Products catalog, inventory reservation holds, and stock movement logs.",
		category: "operations",
		route: "/inventory/products",
		defaultEnabled: true,
		iconName: "Package",
	},
	subscriptions: {
		key: "subscriptions",
		name: "Client Subscriptions",
		description: "Recurring client billing schedules, automated renewals, and dunning management.",
		category: "finance",
		route: "/billing/subscriptions",
		defaultEnabled: true,
		iconName: "Repeat",
	},
	automations: {
		key: "automations",
		name: "Workflow Automations",
		description: "Trigger-action rules, automated emails, webhook dispatches, and inventory sync.",
		category: "automation",
		route: "/automations",
		defaultEnabled: true,
		iconName: "Zap",
	},
	marketing: {
		key: "marketing",
		name: "Campaigns & Ad Leads",
		description: "Inbound ad campaign webhooks, lead scoring, and marketing telemetry.",
		category: "sales",
		route: "/marketing/ads",
		defaultEnabled: true,
		iconName: "TrendingUp",
	},
	aiInsights: {
		key: "aiInsights",
		name: "AI Predictive Scoring",
		description: "Automated MQL/SQL classification and pipeline win-probability insights.",
		category: "intelligence",
		route: "/dashboard",
		defaultEnabled: true,
		iconName: "Sparkles",
	},
	customDomains: {
		key: "customDomains",
		name: "Custom Whitelabel Domains",
		description: "Custom CNAME routing and TLS certificate provisioning for tenant portals.",
		category: "platform",
		route: "/settings/branding",
		defaultEnabled: false,
		minRole: "ADMIN",
		iconName: "Globe",
	},
	webhooks: {
		key: "webhooks",
		name: "Outbound Webhooks",
		description: "Real-time HTTPS event notifications delivered via Svix integration.",
		category: "platform",
		route: "/settings/webhooks",
		defaultEnabled: true,
		minRole: "ADMIN",
		iconName: "Zap",
	},
	apiKeys: {
		key: "apiKeys",
		name: "REST API Keys",
		description: "Scoped API credentials for programmatic headless CRM access.",
		category: "platform",
		route: "/settings/api-keys",
		defaultEnabled: true,
		minRole: "ADMIN",
		iconName: "Key",
	},
};

/**
 * Returns all registered features.
 */
export function getAllFeatures(): FeatureDefinition[] {
	return Object.values(FEATURE_REGISTRY);
}

/**
 * Returns a specific feature by its registry key.
 */
export function getFeature(key: string): FeatureDefinition | undefined {
	return FEATURE_REGISTRY[key];
}

/**
 * Returns features filtered by category.
 */
export function getFeaturesByCategory(category: FeatureCategory): FeatureDefinition[] {
	return Object.values(FEATURE_REGISTRY).filter((f) => f.category === category);
}

/**
 * Checks whether a feature is accessible based on tenant entitlements and user role.
 */
export function isFeatureAvailable(
	featureKey: string,
	entitlements?: { features?: Record<string, boolean> } | null,
	userRole?: string | null,
): boolean {
	const feature = FEATURE_REGISTRY[featureKey];
	if (!feature) return false;

	// Super Admin always bypasses
	if (userRole === "SUPER_ADMIN") return true;

	// 1. Check feature flag entitlement if defined
	if (entitlements?.features && featureKey in entitlements.features) {
		if (entitlements.features[featureKey] === false) {
			return false;
		}
	} else if (!feature.defaultEnabled) {
		return false;
	}

	// 2. Check role restriction
	if (feature.minRole) {
		if (feature.minRole === "OWNER" && userRole !== "OWNER") {
			return false;
		}
		if (
			feature.minRole === "ADMIN" &&
			userRole !== "OWNER" &&
			userRole !== "ADMIN"
		) {
			return false;
		}
	}

	return true;
}

/**
 * Computes the accessible sidebar navigation items based on active entitlements and role.
 */
export function getAccessibleNavItems(
	entitlements?: { features?: Record<string, boolean> } | null,
	userRole?: string | null,
) {
	const all = getAllFeatures();
	return all.filter((feat) => isFeatureAvailable(feat.key, entitlements, userRole));
}

/**
 * Resolves the effective active state of a feature flag across the 3-tier cascade:
 * 1. Global / Tenant ConfigCat Remote Flag (`feature_<key>_enabled`), falling back to
 * 2. Tenant-level DB override (`devcrm_tenant_override`), falling back to
 * 3. Static registry `defaultEnabled`.
 */
export async function resolveFeatureActiveState(
	featureKey: string,
	context: FeatureResolutionContext,
	configCatClientOverride?: any,
): Promise<FeatureResolutionResult> {
	const feature = FEATURE_REGISTRY[featureKey];
	const defaultEnabled = feature ? feature.defaultEnabled : false;

	// Super Admin always bypasses feature toggles
	if (context.userRole === "SUPER_ADMIN") {
		return {
			featureKey,
			isEnabled: true,
			source: "CONFIGCAT",
			defaultEnabled,
		};
	}

	// 1. Tier 1: ConfigCat Remote Evaluation
	const flagKey = `feature_${featureKey}_enabled`;
	const configCatDetail = await evaluateFeatureFlagWithDetails(
		flagKey,
		defaultEnabled,
		{
			organizationId: context.organizationId,
			userId: context.userId,
			userEmail: context.userEmail,
			userRole: context.userRole ?? undefined,
			planCode: context.planCode,
		},
		configCatClientOverride,
	);

	if (configCatDetail.source === "CONFIGCAT" && !configCatDetail.isDefaultValue) {
		return {
			featureKey,
			isEnabled: configCatDetail.value,
			source: "CONFIGCAT",
			defaultEnabled,
		};
	}

	// 2. Tier 2: Tenant-level DB Override (from devcrm_tenant_override if provided)
	if (context.dbOverrides && featureKey in context.dbOverrides) {
		return {
			featureKey,
			isEnabled: !!context.dbOverrides[featureKey],
			source: "TENANT_OVERRIDE",
			defaultEnabled,
		};
	}

	// 3. Tier 3: Static Registry Default
	return {
		featureKey,
		isEnabled: defaultEnabled,
		source: "REGISTRY_DEFAULT",
		defaultEnabled,
	};
}

/**
 * Resolves active states for all registered platform features across the 3-tier cascade.
 */
export async function resolveAllFeatures(
	context: FeatureResolutionContext,
	configCatClientOverride?: any,
): Promise<Record<string, FeatureResolutionResult>> {
	const keys = Object.keys(FEATURE_REGISTRY);
	const results: Record<string, FeatureResolutionResult> = {};
	await Promise.all(
		keys.map(async (key) => {
			results[key] = await resolveFeatureActiveState(
				key,
				context,
				configCatClientOverride,
			);
		}),
	);
	return results;
}
