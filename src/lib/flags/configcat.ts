/**
 * ConfigCat Feature Flags & Remote Configuration Client
 * Server-side evaluation wrapper utilizing @configcat/sdk/node.
 * Enforces tenant-based user targeting and safe offline fallbacks.
 */

import * as configcat from "@configcat/sdk/node";

export interface TenantTargetingContext {
	readonly organizationId: string;
	readonly userId?: string;
	readonly userEmail?: string;
	readonly userRole?: string;
	readonly planCode?: string;
	readonly dodoEntitlements?: readonly string[];
	readonly customAttributes?: Record<string, string | number | boolean>;
}

declare global {
	var __devcrm_configcat_client: configcat.IConfigCatClient | null | undefined;
}

export function getConfigCatClient(
	sdkKeyOverride?: string,
): configcat.IConfigCatClient | null {
	const sdkKey = sdkKeyOverride ?? process.env.CONFIGCAT_SDK_KEY;

	if (!sdkKey || sdkKey.trim() === "") {
		return null;
	}

	if (globalThis.__devcrm_configcat_client) {
		return globalThis.__devcrm_configcat_client;
	}

	try {
		const client = configcat.getClient(
			sdkKey.trim(),
			configcat.PollingMode.LazyLoad,
			{
				cacheTimeToLiveSeconds: 60,
				logger: configcat.createConsoleLogger(configcat.LogLevel.Off),
			},
		);

		globalThis.__devcrm_configcat_client = client;
		return client;
	} catch (error) {
		console.warn(
			"[ConfigCat] Failed to initialize ConfigCat client. Falling back to offline defaults.",
			error,
		);
		return null;
	}
}

export function createConfigCatUser(
	context?: TenantTargetingContext,
): configcat.User | undefined {
	if (!context || !context.organizationId) {
		return undefined;
	}

	const custom: Record<string, string | number | boolean> = {
		tenantId: context.organizationId,
		role: context.userRole ?? "MEMBER",
		plan: context.planCode ?? "FREE",
		environment: process.env.NODE_ENV ?? "development",
		...(context.customAttributes ?? {}),
	};

	if (context.dodoEntitlements && context.dodoEntitlements.length > 0) {
		custom.dodoEntitlements = context.dodoEntitlements.join(",");
	}

	if (context.userId) {
		custom.userId = context.userId;
	}

	return new configcat.User(
		context.organizationId,
		context.userEmail,
		undefined,
		custom as Record<string, any>,
	);
}

export interface FlagEvaluationDetail<T> {
	readonly value: T;
	readonly isDefaultValue: boolean;
	readonly source: "CONFIGCAT" | "FALLBACK";
}

export async function evaluateFeatureFlagWithDetails(
	flagKey: string,
	defaultValue: boolean,
	context?: TenantTargetingContext,
	clientOverride?: configcat.IConfigCatClient | null,
): Promise<FlagEvaluationDetail<boolean>> {
	const client = clientOverride ?? getConfigCatClient();

	if (!client) {
		return {
			value: defaultValue,
			isDefaultValue: true,
			source: "FALLBACK",
		};
	}

	try {
		const user = createConfigCatUser(context);
		const details = await client.getValueDetailsAsync(
			flagKey,
			defaultValue,
			user,
		);
		return {
			value: details.value,
			isDefaultValue: details.isDefaultValue,
			source: details.isDefaultValue ? "FALLBACK" : "CONFIGCAT",
		};
	} catch (error) {
		console.warn(
			`[ConfigCat] Error evaluating flag "${flagKey}". Using default (${defaultValue}):`,
			error,
		);
		return {
			value: defaultValue,
			isDefaultValue: true,
			source: "FALLBACK",
		};
	}
}

export async function evaluateFeatureFlag(
	flagKey: string,
	defaultValue: boolean,
	context?: TenantTargetingContext,
	clientOverride?: configcat.IConfigCatClient | null,
): Promise<boolean> {
	const details = await evaluateFeatureFlagWithDetails(
		flagKey,
		defaultValue,
		context,
		clientOverride,
	);
	return details.value;
}

export async function evaluateSetting<T>(
	settingKey: string,
	defaultValue: T,
	context?: TenantTargetingContext,
	clientOverride?: configcat.IConfigCatClient | null,
): Promise<T> {
	const client = clientOverride ?? getConfigCatClient();

	if (!client) {
		return defaultValue;
	}

	try {
		const user = createConfigCatUser(context);
		return (await client.getValueAsync(
			settingKey,
			defaultValue as any,
			user,
		)) as T;
	} catch (error) {
		console.warn(
			`[ConfigCat] Error evaluating setting "${settingKey}". Using default:`,
			error,
		);
		return defaultValue;
	}
}

export async function disposeConfigCatClient(): Promise<void> {
	if (globalThis.__devcrm_configcat_client) {
		globalThis.__devcrm_configcat_client.dispose();
		globalThis.__devcrm_configcat_client = null;
	}
}
