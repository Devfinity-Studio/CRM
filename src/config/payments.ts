import { z } from "zod";
import type { RuntimeFeatureKey } from "./features";

export const platformGatewayProviderSchema = z.enum(["DODO", "RAZORPAY"]);
export type PlatformGatewayProvider = z.infer<
	typeof platformGatewayProviderSchema
>;

export const tenantGatewayProviderSchema = z.enum(["RAZORPAY", "STRIPE"]);
export type TenantGatewayProvider = z.infer<typeof tenantGatewayProviderSchema>;

export interface PlatformGatewayDefinition {
	readonly id: PlatformGatewayProvider;
	readonly name: string;
	readonly description: string;
	readonly featureKey: RuntimeFeatureKey;
	readonly supportedCurrencies: readonly string[];
	readonly badge: string;
}

export const PLATFORM_GATEWAYS: Record<
	PlatformGatewayProvider,
	PlatformGatewayDefinition
> = {
	DODO: {
		id: "DODO",
		name: "Dodo Payments",
		description:
			"Global Merchant of Record checkout supporting international cards, Apple Pay, and tax compliance.",
		featureKey: "dodo_payments",
		supportedCurrencies: ["USD", "EUR", "GBP", "INR"],
		badge: "Global Cards",
	},
	RAZORPAY: {
		id: "RAZORPAY",
		name: "Razorpay",
		description:
			"Domestic & international checkout supporting UPI, NetBanking, Indian cards, and RuPay.",
		featureKey: "razorpay_payments",
		supportedCurrencies: ["INR", "USD"],
		badge: "INR / UPI",
	},
} as const;

export const PAYMENT_CONFIG_KEYS = {
	DEFAULT_PLATFORM_GATEWAY: "billing.default_platform_gateway",
	DEFAULT_PLATFORM_CURRENCY: "billing.default_platform_currency",
	ALLOW_GATEWAY_SWITCHING: "billing.allow_gateway_switching",
	REGION_GATEWAY_MAP: "billing.region_gateway_map",
} as const;

export const DEFAULT_REGION_GATEWAY_MAP: Record<
	string,
	PlatformGatewayProvider
> = {
	IN: "RAZORPAY",
	US: "DODO",
	GB: "DODO",
	EU: "DODO",
	AE: "DODO",
	SG: "DODO",
	GLOBAL: "DODO",
};
