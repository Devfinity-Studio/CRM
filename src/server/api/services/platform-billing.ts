import { and, desc, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { revalidatePath, revalidateTag } from "next/cache";
import {
	DEFAULT_REGION_GATEWAY_MAP,
	PAYMENT_CONFIG_KEYS,
	PLATFORM_GATEWAYS,
	type PlatformGatewayProvider,
} from "~/config/payments";
import {
	getSystemConfig,
	resolveFeatureFlag,
} from "~/server/config/runtime-config";
import type * as schema from "~/server/db/schema";
import {
	organizationMembers,
	organizations,
	paymentWebhookEvents,
	subscriptionPlans,
	subscriptions,
	users,
} from "~/server/db/schema";
import { emitDomainEvent } from "~/server/events/event-bus";
import { getExchangeRate } from "~/server/finance/fx-engine";
import { getDodoClient, isDodoConfigured } from "~/server/payments/dodo-client";
import {
	createRazorpayOrder,
	isRazorpayConfigured,
	verifyRazorpayPaymentSignature,
} from "~/server/payments/razorpay-client";

export interface PlatformCheckoutSessionInput {
	organizationId: string;
	planId: string;
	billingCycle: "monthly" | "yearly";
	customerEmail: string;
	customerName: string;
	returnUrl: string;
	provider?: PlatformGatewayProvider;
}

export interface PlatformCheckoutSessionResult {
	provider: PlatformGatewayProvider;
	checkoutUrl?: string;
	sessionId: string;
	razorpayOrder?: {
		orderId: string;
		amount: number;
		currency: string;
		keyId: string;
		planName: string;
		customerEmail: string;
		customerName: string;
	};
}

export interface PlatformBillingWebhookEvent {
	event_type:
		| "subscription.active"
		| "subscription.renewed"
		| "subscription.cancelled"
		| "subscription.on_hold"
		| "subscription.plan_changed"
		| "payment.succeeded"
		| "payment.failed";
	data: {
		subscription_id?: string;
		customer_id?: string;
		customer?: {
			customer_id?: string;
			email?: string;
			name?: string;
		};
		metadata?: {
			organizationId?: string;
			planId?: string;
			billingCycle?: string;
		};
		product_id?: string;
		next_billing_date?: string;
		status?: string;
	};
}

const EU_COUNTRY_CODES = new Set([
	"AT",
	"BE",
	"BG",
	"HR",
	"CY",
	"CZ",
	"DK",
	"EE",
	"FI",
	"FR",
	"DE",
	"GR",
	"HU",
	"IE",
	"IT",
	"LV",
	"LT",
	"LU",
	"MT",
	"NL",
	"PL",
	"PT",
	"RO",
	"SK",
	"SI",
	"ES",
	"SE",
]);

function normalizeOrgRegionCode(org?: Record<string, unknown>): string | null {
	if (!org) return null;
	const rawCountry = String(org.addressCountry || org.country || "")
		.trim()
		.toUpperCase();
	const rawCode = String(org.countryCode || "")
		.trim()
		.toUpperCase();

	if (
		rawCountry === "IN" ||
		rawCountry === "INDIA" ||
		rawCode === "+91" ||
		rawCode === "IN"
	) {
		return "IN";
	}
	if (
		rawCountry === "US" ||
		rawCountry === "USA" ||
		rawCountry === "UNITED STATES" ||
		rawCountry === "UNITED STATES OF AMERICA" ||
		rawCode === "+1" ||
		rawCode === "US"
	) {
		return "US";
	}
	if (
		rawCountry === "GB" ||
		rawCountry === "UK" ||
		rawCountry === "UNITED KINGDOM" ||
		rawCode === "+44" ||
		rawCode === "GB"
	) {
		return "GB";
	}
	if (
		rawCountry === "AE" ||
		rawCountry === "UAE" ||
		rawCountry === "UNITED ARAB EMIRATES"
	) {
		return "AE";
	}
	if (rawCountry === "SG" || rawCountry === "SINGAPORE") {
		return "SG";
	}
	if (rawCountry.length === 2) {
		return rawCountry;
	}
	return null;
}

/**
 * Resolves the default platform payment gateway for an organization's region,
 * falling back to GLOBAL or the global default platform gateway.
 */
export async function resolveRegionDefaultGateway(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	fallbackDefault: PlatformGatewayProvider,
): Promise<{ gateway: PlatformGatewayProvider; region: string }> {
	const [org, regionMap] = await Promise.all([
		db.query.organizations
			?.findFirst?.({
				where: eq(organizations.id, organizationId),
			})
			?.catch(() => undefined) ?? Promise.resolve(undefined),
		getSystemConfig<Record<string, PlatformGatewayProvider>>(
			db,
			PAYMENT_CONFIG_KEYS.REGION_GATEWAY_MAP,
			DEFAULT_REGION_GATEWAY_MAP,
		).catch(() => DEFAULT_REGION_GATEWAY_MAP),
	]);

	const countryCode = normalizeOrgRegionCode(
		org as Record<string, unknown> | undefined,
	);

	if (countryCode && regionMap[countryCode]) {
		return { gateway: regionMap[countryCode], region: countryCode };
	}
	if (countryCode && EU_COUNTRY_CODES.has(countryCode) && regionMap.EU) {
		return { gateway: regionMap.EU, region: "EU" };
	}
	if (regionMap.GLOBAL) {
		return { gateway: regionMap.GLOBAL, region: countryCode ?? "GLOBAL" };
	}
	return { gateway: fallbackDefault, region: countryCode ?? "GLOBAL" };
}

/**
 * Resolves available platform payment gateways for an organization using
 * admin feature flags (ConfigCat + 5-layer runtime resolver) and env readiness.
 */
export async function getAvailablePlatformGateways(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
) {
	const [
		dodoFlag,
		razorpayFlag,
		dodoConfigEnabled,
		razorpayConfigEnabled,
		globalDefaultGateway,
		defaultCurrency,
		allowSwitch,
	] = await Promise.all([
		resolveFeatureFlag(db, "dodo_payments", { organizationId }),
		resolveFeatureFlag(db, "razorpay_payments", { organizationId }),
		getSystemConfig<boolean>(db, "billing.dodo_enabled", true),
		getSystemConfig<boolean>(db, "billing.razorpay_enabled", true),
		getSystemConfig<PlatformGatewayProvider>(
			db,
			PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_GATEWAY,
			"DODO",
		),
		getSystemConfig<string>(
			db,
			PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_CURRENCY,
			"INR",
		),
		getSystemConfig<boolean>(
			db,
			PAYMENT_CONFIG_KEYS.ALLOW_GATEWAY_SWITCHING,
			false,
		),
	]);

	const { gateway: defaultGateway, region: resolvedRegion } =
		await resolveRegionDefaultGateway(db, organizationId, globalDefaultGateway);

	const gateways = [
		{
			...PLATFORM_GATEWAYS.DODO,
			enabled: dodoFlag.enabled && dodoConfigEnabled,
			configured: isDodoConfigured(),
			resolutionLayer: dodoFlag.layer,
		},
		{
			...PLATFORM_GATEWAYS.RAZORPAY,
			enabled: razorpayFlag.enabled && razorpayConfigEnabled,
			configured: isRazorpayConfigured(),
			resolutionLayer: razorpayFlag.layer,
		},
	].filter((g) => g.enabled);

	return {
		gateways,
		defaultGateway,
		resolvedRegion,
		defaultCurrency,
		allowGatewaySwitching: allowSwitch,
	};
}

/**
 * Creates a hosted checkout session (Dodo Payments) or Order (Razorpay) for platform SaaS subscriptions.
 */
export async function createPlatformCheckoutSession(
	db: PostgresJsDatabase<typeof schema>,
	input: PlatformCheckoutSessionInput,
): Promise<PlatformCheckoutSessionResult> {
	const plan = await db.query.subscriptionPlans.findFirst({
		where: eq(subscriptionPlans.id, input.planId),
	});

	if (!plan) {
		throw new Error("Target subscription plan not found.");
	}

	const [
		defaultGateway,
		dodoFlag,
		rzpFlag,
		dodoConfigEnabled,
		razorpayConfigEnabled,
	] = await Promise.all([
		getSystemConfig<PlatformGatewayProvider>(
			db,
			PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_GATEWAY,
			"DODO",
		),
		resolveFeatureFlag(db, "dodo_payments", {
			organizationId: input.organizationId,
		}),
		resolveFeatureFlag(db, "razorpay_payments", {
			organizationId: input.organizationId,
		}),
		getSystemConfig<boolean>(db, "billing.dodo_enabled", true),
		getSystemConfig<boolean>(db, "billing.razorpay_enabled", true),
	]);

	const dodoEnabled = dodoFlag.enabled && dodoConfigEnabled;
	const razorpayEnabled = rzpFlag.enabled && razorpayConfigEnabled;
	const { gateway: regionDefaultGateway } = await resolveRegionDefaultGateway(
		db,
		input.organizationId,
		defaultGateway,
	);
	const selectedProvider: PlatformGatewayProvider =
		input.provider ?? regionDefaultGateway;

	const sessionId = `pl_sess_${input.organizationId.slice(0, 8)}_${Date.now()}`;

	const tryRazorpay = async (): Promise<PlatformCheckoutSessionResult> => {
		if (!razorpayEnabled) {
			throw new Error("Razorpay checkout is currently disabled by admin.");
		}

		const unitPrice =
			input.billingCycle === "yearly" ? plan.priceYearly : plan.priceMonthly;
		if (!unitPrice || unitPrice <= 0) {
			throw new Error("Please select a paid plan to upgrade.");
		}

		const currency = (
			await getSystemConfig<string>(
				db,
				PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_CURRENCY,
				"INR",
			)
		).toUpperCase();

		const amountSubunits = Math.max(100, Math.round(unitPrice * 100));

		if (isRazorpayConfigured()) {
			const order = await createRazorpayOrder({
				amountSubunits,
				currency,
				receipt: `sub_${input.organizationId.slice(0, 12)}_${Date.now()}`,
				notes: {
					organizationId: input.organizationId,
					planId: input.planId,
					billingCycle: input.billingCycle,
				},
			});

			return {
				provider: "RAZORPAY",
				sessionId: order.orderId,
				razorpayOrder: {
					orderId: order.orderId,
					amount: order.amount,
					currency: order.currency,
					keyId: order.keyId,
					planName: plan.name,
					customerEmail: input.customerEmail,
					customerName: input.customerName,
				},
			};
		}

		// Dev/offline fallback
		return {
			provider: "RAZORPAY",
			sessionId,
			checkoutUrl: `${input.returnUrl}?session_id=${sessionId}&provider=RAZORPAY&status=success&plan_id=${input.planId}`,
		};
	};

	const tryDodo = async (): Promise<PlatformCheckoutSessionResult | null> => {
		if (!dodoEnabled || !isDodoConfigured()) {
			return null;
		}
		try {
			const client = getDodoClient();
			const planMetadata =
				((plan as Record<string, unknown>).metadata as Record<
					string,
					unknown
				>) || {};
			const dodoProductMap = await getSystemConfig<
				Record<string, { monthlyProductId?: string; yearlyProductId?: string }>
			>(db, "billing.dodo_product_map", {});
			const mapped = dodoProductMap[plan.id];
			const productId =
				(input.billingCycle === "yearly"
					? mapped?.yearlyProductId
					: mapped?.monthlyProductId) ||
				mapped?.monthlyProductId ||
				mapped?.yearlyProductId ||
				(planMetadata.dodoProductId as string) ||
				process.env.DODO_DEFAULT_PRODUCT_ID;

			if (!productId) {
				return null;
			}

			const session = await client.checkoutSessions.create({
				product_cart: [{ product_id: productId, quantity: 1 }],
				customer: {
					email: input.customerEmail,
					name: input.customerName,
				},
				metadata: {
					organizationId: input.organizationId,
					planId: input.planId,
					billingCycle: input.billingCycle,
				},
				return_url: input.returnUrl,
			});

			if (session?.checkout_url) {
				return {
					provider: "DODO",
					checkoutUrl: session.checkout_url,
					sessionId: session.session_id || sessionId,
				};
			}
			return null;
		} catch (e) {
			console.error(
				"[PlatformBilling] Dodo SDK checkoutSession error (failing over):",
				e,
			);
			return null;
		}
	};

	if (!dodoEnabled && !razorpayEnabled) {
		throw new Error(
			"All platform payment gateways are currently disabled by admin.",
		);
	}

	if (selectedProvider === "RAZORPAY") {
		if (razorpayEnabled) {
			try {
				return await tryRazorpay();
			} catch (e) {
				if (dodoEnabled) {
					const dodoRes = await tryDodo();
					if (dodoRes) return dodoRes;
				}
				throw e;
			}
		}
		if (dodoEnabled) {
			const dodoRes = await tryDodo();
			if (dodoRes) return dodoRes;
		}
	} else {
		// Default: try Dodo first, auto-failover to Razorpay if Dodo is disabled or down
		if (dodoEnabled) {
			const dodoRes = await tryDodo();
			if (dodoRes) return dodoRes;
		}
		if (razorpayEnabled) {
			return await tryRazorpay();
		}
	}

	// Compliant fallback hosted URL for development & offline environments when neither SDK is configured
	const checkoutUrl = `${input.returnUrl}?session_id=${sessionId}&provider=DODO&status=success&plan_id=${input.planId}`;
	return { provider: "DODO", checkoutUrl, sessionId };
}

/**
 * Verifies a Razorpay Checkout payment signature synchronously and activates the plan atomically.
 */
export async function verifyRazorpayPlatformPayment(
	db: PostgresJsDatabase<typeof schema>,
	input: {
		organizationId: string;
		planId: string;
		billingCycle: "monthly" | "yearly";
		razorpayOrderId: string;
		razorpayPaymentId: string;
		razorpaySignature: string;
	},
) {
	const isValid = verifyRazorpayPaymentSignature({
		orderId: input.razorpayOrderId,
		paymentId: input.razorpayPaymentId,
		signature: input.razorpaySignature,
	});

	if (!isValid) {
		throw new Error("Invalid Razorpay payment signature.");
	}

	const plan = await db.query.subscriptionPlans.findFirst({
		where: eq(subscriptionPlans.id, input.planId),
	});
	if (!plan) {
		throw new Error("Target subscription plan not found.");
	}

	const now = new Date();
	const periodEnd = new Date(
		now.getTime() +
			(input.billingCycle === "yearly" ? 365 : 30) * 24 * 60 * 60 * 1000,
	);

	await db.transaction(async (tx) => {
		await tx
			.insert(paymentWebhookEvents)
			.values({
				gateway: "RAZORPAY",
				eventId: input.razorpayPaymentId,
				eventType: "payment.captured",
				organizationId: input.organizationId,
				payload: JSON.stringify({
					orderId: input.razorpayOrderId,
					paymentId: input.razorpayPaymentId,
					planId: input.planId,
					billingCycle: input.billingCycle,
				}),
				status: "PROCESSED",
			})
			.onConflictDoNothing({
				target: [paymentWebhookEvents.gateway, paymentWebhookEvents.eventId],
			});

		const existingSub = await tx.query.subscriptions.findFirst({
			where: eq(subscriptions.organizationId, input.organizationId),
		});

		if (existingSub) {
			await tx
				.update(subscriptions)
				.set({
					planId: plan.id,
					status: "ACTIVE",
					currentPeriodStart: now,
					currentPeriodEnd: periodEnd,
				})
				.where(eq(subscriptions.id, existingSub.id));
		} else {
			await tx.insert(subscriptions).values({
				organizationId: input.organizationId,
				planId: plan.id,
				status: "ACTIVE",
				currentPeriodStart: now,
				currentPeriodEnd: periodEnd,
			});
		}

		await tx
			.update(organizations)
			.set({ planId: plan.id })
			.where(eq(organizations.id, input.organizationId));
	});

	try {
		revalidateTag(`tenant-entitlements-${input.organizationId}`);
		revalidatePath("/settings/billing");
		revalidatePath("/dashboard");
	} catch {
		// Safe when called outside Next.js request lifecycle
	}

	return {
		success: true,
		planName: plan.name,
		planCode: plan.code,
	};
}

/**
 * Reconciles a Dodo Payments return redirect synchronously (for local dev or when
 * the redirect lands before the async webhook) and activates the upgraded plan.
 */
export async function reconcileDodoPlatformReturn(
	db: PostgresJsDatabase<typeof schema>,
	input: {
		organizationId: string;
		sessionId?: string;
		paymentId?: string;
		subscriptionId?: string;
		planId?: string;
		status?: string;
	},
): Promise<{
	reconciled: boolean;
	planName?: string;
	planCode?: string;
}> {
	let targetPlanId = input.planId;
	let billingCycle: "monthly" | "yearly" = "monthly";
	let verified = false;
	let dodoCustomerId: string | undefined;
	let dodoSubscriptionId = input.subscriptionId;

	if (isDodoConfigured()) {
		const client = getDodoClient();

		if (input.paymentId) {
			const payment = await client.payments
				.retrieve(input.paymentId)
				.catch(() => null);
			if (payment) {
				const pAny = payment as unknown as Record<string, unknown>;
				const meta = (pAny.metadata as Record<string, string>) ?? {};
				if (
					meta.organizationId &&
					meta.organizationId !== input.organizationId
				) {
					throw new Error("Payment does not belong to this organization.");
				}
				const status = String(pAny.status ?? "").toLowerCase();
				if (
					status === "succeeded" ||
					status === "paid" ||
					status === "active"
				) {
					verified = true;
					targetPlanId = meta.planId || targetPlanId;
					if (meta.billingCycle === "yearly") billingCycle = "yearly";
					dodoSubscriptionId =
						(pAny.subscription_id as string | undefined) || dodoSubscriptionId;
					dodoCustomerId =
						(pAny.customer as { customer_id?: string } | undefined)
							?.customer_id || dodoCustomerId;
				}
			}
		}

		if (!verified && input.subscriptionId) {
			const sub = await client.subscriptions
				.retrieve(input.subscriptionId)
				.catch(() => null);
			if (sub) {
				const sAny = sub as unknown as Record<string, unknown>;
				const meta = (sAny.metadata as Record<string, string>) ?? {};
				if (
					meta.organizationId &&
					meta.organizationId !== input.organizationId
				) {
					throw new Error("Subscription does not belong to this organization.");
				}
				const status = String(sAny.status ?? "").toLowerCase();
				if (status === "active" || status === "succeeded") {
					verified = true;
					targetPlanId = meta.planId || targetPlanId;
					if (meta.billingCycle === "yearly") billingCycle = "yearly";
					dodoCustomerId =
						(sAny.customer as { customer_id?: string } | undefined)
							?.customer_id || dodoCustomerId;
				}
			}
		}

		if (
			!verified &&
			input.sessionId &&
			!input.sessionId.startsWith("pl_sess_")
		) {
			const sess = await client.checkoutSessions
				.retrieve(input.sessionId)
				.catch(() => null);
			if (sess) {
				const csAny = sess as unknown as Record<string, unknown>;
				const payStatus = String(csAny.payment_status ?? "").toLowerCase();
				if (payStatus === "succeeded" || payStatus === "paid") {
					verified = true;
					dodoCustomerId =
						(csAny.customer_id as string | undefined) || dodoCustomerId;
				}
			}
		}
	} else if (
		input.sessionId?.startsWith("pl_sess_") &&
		input.status === "success" &&
		targetPlanId
	) {
		verified = true;
	}

	if (!verified || !targetPlanId) {
		return { reconciled: false };
	}

	const plan = await db.query.subscriptionPlans.findFirst({
		where: eq(subscriptionPlans.id, targetPlanId),
	});
	if (!plan) {
		return { reconciled: false };
	}

	const now = new Date();
	const periodEnd = new Date(
		now.getTime() +
			(billingCycle === "yearly" ? 365 : 30) * 24 * 60 * 60 * 1000,
	);

	await db.transaction(async (tx) => {
		const existingSub = await tx.query.subscriptions.findFirst({
			where: eq(subscriptions.organizationId, input.organizationId),
		});

		if (existingSub) {
			await tx
				.update(subscriptions)
				.set({
					planId: plan.id,
					status: "ACTIVE",
					currentPeriodStart: now,
					currentPeriodEnd: periodEnd,
					...(dodoSubscriptionId ? { dodoSubscriptionId } : {}),
					...(dodoCustomerId ? { dodoCustomerId } : {}),
				} as Record<string, unknown>)
				.where(eq(subscriptions.id, existingSub.id));
		} else {
			await tx.insert(subscriptions).values({
				organizationId: input.organizationId,
				planId: plan.id,
				status: "ACTIVE",
				currentPeriodStart: now,
				currentPeriodEnd: periodEnd,
				...(dodoSubscriptionId ? { dodoSubscriptionId } : {}),
				...(dodoCustomerId ? { dodoCustomerId } : {}),
			} as typeof subscriptions.$inferInsert);
		}

		await tx
			.update(organizations)
			.set({ planId: plan.id })
			.where(eq(organizations.id, input.organizationId));
	});

	try {
		revalidateTag(`tenant-entitlements-${input.organizationId}`);
		revalidatePath("/settings/billing");
		revalidatePath("/dashboard");
		revalidatePath("/upgrade");
	} catch {
		// Safe outside Next.js request lifecycle
	}

	return {
		reconciled: true,
		planName: plan.name,
		planCode: plan.code,
	};
}

/**
 * Creates a hosted Customer Portal session via Dodo Payments.
 */
/**
 * Resolves the Dodo customer ID and subscription ID for an organization from
 * DB fields, stored Dodo webhook payloads, or live Dodo customer/subscription lookup.
 */
async function resolveDodoIdsForOrganization(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	org?: Record<string, unknown>,
	sub?: Record<string, unknown>,
): Promise<{ customerId?: string; subscriptionId?: string }> {
	let customerId =
		(org?.dodoCustomerId as string | undefined) ||
		(sub?.dodoCustomerId as string | undefined);
	let subscriptionId = sub?.dodoSubscriptionId as string | undefined;

	// 1. Check stored Dodo webhook payloads for this organization
	if (
		(!customerId || !subscriptionId) &&
		db.query.paymentWebhookEvents?.findMany
	) {
		try {
			const events = await db.query.paymentWebhookEvents.findMany({
				where: and(
					eq(paymentWebhookEvents.organizationId, organizationId),
					eq(paymentWebhookEvents.gateway, "DODO"),
				),
				orderBy: [desc(paymentWebhookEvents.processedAt)],
				limit: 10,
			});
			for (const ev of events) {
				try {
					const raw = JSON.parse(ev.payload) as Record<string, any>;
					const subId = raw?.data?.subscription_id ?? raw?.subscription_id;
					const custId =
						raw?.data?.customer?.customer_id ??
						raw?.data?.customer_id ??
						raw?.customer?.customer_id ??
						raw?.customer_id;
					if (!subscriptionId && typeof subId === "string" && subId) {
						subscriptionId = subId;
					}
					if (!customerId && typeof custId === "string" && custId) {
						customerId = custId;
					}
					if (customerId && subscriptionId) break;
				} catch {
					// Ignore malformed JSON
				}
			}
		} catch {
			// Safe fallback for partial test mocks
		}
	}

	if (!isDodoConfigured()) {
		return { customerId, subscriptionId };
	}

	const client = getDodoClient();

	// 2. If we have subscriptionId but not customerId, retrieve subscription
	if (!customerId && subscriptionId) {
		try {
			const dodoSub = await client.subscriptions.retrieve(subscriptionId);
			customerId = dodoSub?.customer?.customer_id ?? customerId;
		} catch {
			// Ignore lookup failure
		}
	}

	// 3. Fallback: look up customer & active subscription in Dodo by org member email
	if ((!customerId || !subscriptionId) && typeof db.select === "function") {
		try {
			const memberRows = await db
				.select({ email: users.email })
				.from(organizationMembers)
				.innerJoin(users, eq(organizationMembers.userId, users.id))
				.where(eq(organizationMembers.organizationId, organizationId))
				.limit(5);

			for (const row of memberRows) {
				if (!row.email) continue;
				if (!customerId) {
					for await (const cust of client.customers.list({
						email: row.email,
					})) {
						if (cust.customer_id) {
							customerId = cust.customer_id;
							break;
						}
					}
				}
				if (customerId && !subscriptionId) {
					for await (const dodoSub of client.subscriptions.list({
						customer_id: customerId,
					})) {
						if (
							dodoSub.subscription_id &&
							(dodoSub.status === "active" || !subscriptionId)
						) {
							subscriptionId = dodoSub.subscription_id;
							if (dodoSub.status === "active") break;
						}
					}
				}
				if (customerId && subscriptionId) break;
			}
		} catch {
			// Ignore lookup failure
		}
	}

	return { customerId, subscriptionId };
}

export async function createPlatformCustomerPortalSession(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	returnUrl: string,
): Promise<{ portalUrl: string }> {
	const [org, sub] = await Promise.all([
		db.query.organizations.findFirst({
			where: eq(organizations.id, organizationId),
		}),
		db.query.subscriptions?.findFirst?.({
			where: eq(subscriptions.organizationId, organizationId),
		}) ?? Promise.resolve(undefined),
	]);

	if (!org) {
		throw new Error("Organization not found.");
	}

	const { customerId } = await resolveDodoIdsForOrganization(
		db,
		organizationId,
		org as Record<string, unknown>,
		sub as Record<string, unknown> | undefined,
	);

	if (customerId && isDodoConfigured()) {
		try {
			const client = getDodoClient();
			const session = await client.customers.customerPortal.create(customerId, {
				return_url: returnUrl,
			});
			if (session?.link) {
				return { portalUrl: session.link };
			}
		} catch (e) {
			console.error("[PlatformBilling] Dodo CustomerPortal error:", e);
		}
	}

	// Fallback returnUrl if portal session cannot be generated
	return { portalUrl: `${returnUrl}?portal=unavailable` };
}

/**
 * Cancels the organization's active platform subscription (either immediately
 * or at the end of the current billing period) and syncs with Dodo Payments.
 */
export async function cancelPlatformSubscription(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	immediate = false,
): Promise<{
	cancelled: boolean;
	status: string;
	effectiveAt?: Date | null;
}> {
	const sub = await db.query.subscriptions.findFirst({
		where: eq(subscriptions.organizationId, organizationId),
	});

	if (!sub) {
		throw new Error("No active subscription found for this workspace.");
	}

	const { subscriptionId: dodoSubId } = await resolveDodoIdsForOrganization(
		db,
		organizationId,
		undefined,
		sub as Record<string, unknown>,
	);

	if (dodoSubId && isDodoConfigured()) {
		try {
			const client = getDodoClient();
			await client.subscriptions.update(
				dodoSubId,
				immediate
					? { status: "cancelled" }
					: { cancel_at_next_billing_date: true },
			);
		} catch (err) {
			console.error("[PlatformBilling] Failed to cancel in Dodo:", err);
		}
	}

	if (immediate) {
		const freePlan = await db.query.subscriptionPlans.findFirst({
			where: eq(subscriptionPlans.priceMonthly, 0),
		});

		await db.transaction(async (tx) => {
			await tx
				.update(subscriptions)
				.set({
					status: "CANCELED",
					...(freePlan ? { planId: freePlan.id } : {}),
				})
				.where(eq(subscriptions.id, sub.id));

			await tx
				.update(organizations)
				.set({
					planId: freePlan ? freePlan.id : null,
				})
				.where(eq(organizations.id, organizationId));
		});
	} else {
		await db
			.update(subscriptions)
			.set({ status: "CANCELED" })
			.where(eq(subscriptions.id, sub.id));
	}

	try {
		revalidateTag(`tenant-entitlements-${organizationId}`);
		revalidatePath("/settings/billing");
		revalidatePath("/dashboard");
		revalidatePath("/upgrade");
	} catch {
		// Safe outside Next.js request lifecycle
	}

	return {
		cancelled: true,
		status: "CANCELED",
		effectiveAt: immediate ? new Date() : sub.currentPeriodEnd,
	};
}

/**
 * Generates a hosted payment-method update link via Dodo Payments (or falls
 * back to the Customer Portal session).
 */
export async function createPlatformUpdatePaymentMethodSession(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
	returnUrl: string,
): Promise<{ url: string }> {
	const sub = await db.query.subscriptions?.findFirst?.({
		where: eq(subscriptions.organizationId, organizationId),
	});
	const { subscriptionId: dodoSubId } = await resolveDodoIdsForOrganization(
		db,
		organizationId,
		undefined,
		sub as Record<string, unknown> | undefined,
	);

	if (dodoSubId && isDodoConfigured()) {
		try {
			const client = getDodoClient();
			const res = await client.subscriptions.updatePaymentMethod(dodoSubId, {
				payment_method: { type: "new", return_url: returnUrl },
			});
			if (res?.payment_link) {
				return { url: res.payment_link };
			}
		} catch (err) {
			console.error(
				"[PlatformBilling] Dodo updatePaymentMethod error (falling back to portal):",
				err,
			);
		}
	}

	const portal = await createPlatformCustomerPortalSession(
		db,
		organizationId,
		returnUrl,
	);
	if (portal.portalUrl.endsWith("?portal=unavailable")) {
		throw new Error(
			"No active Dodo subscription found for this workspace. Payment method updates are only available for recurring Dodo subscriptions.",
		);
	}
	return { url: portal.portalUrl };
}

export interface PlatformPaymentHistoryItem {
	id: string;
	date: string;
	gateway: string;
	eventType: string;
	status: string;
	amount: number | null;
	currency: string | null;
	referenceId: string;
}

/**
 * Lists recent platform subscription payments for an organization from local
 * webhook/verification logs enriched with live Dodo payment records when available.
 */
export async function getPlatformPaymentHistory(
	db: PostgresJsDatabase<typeof schema>,
	organizationId: string,
): Promise<PlatformPaymentHistoryItem[]> {
	const [events, sub] = await Promise.all([
		db.query.paymentWebhookEvents.findMany({
			where: eq(paymentWebhookEvents.organizationId, organizationId),
			orderBy: [desc(paymentWebhookEvents.processedAt)],
			limit: 25,
		}),
		db.query.subscriptions.findFirst({
			where: eq(subscriptions.organizationId, organizationId),
		}),
	]);

	const items: PlatformPaymentHistoryItem[] = [];
	const seenIds = new Set<string>();

	const { subscriptionId: dodoSubId } = await resolveDodoIdsForOrganization(
		db,
		organizationId,
		undefined,
		sub as Record<string, unknown> | undefined,
	);
	if (dodoSubId && isDodoConfigured()) {
		try {
			const client = getDodoClient();
			for await (const p of client.payments.list({
				subscription_id: dodoSubId,
			})) {
				const pAny = p as unknown as Record<string, unknown>;
				const pid = String(pAny.payment_id ?? "");
				if (!pid || seenIds.has(pid)) continue;
				seenIds.add(pid);
				items.push({
					id: pid,
					date: String(pAny.created_at ?? new Date().toISOString()),
					gateway: "DODO",
					eventType: "subscription.payment",
					status: String(pAny.status ?? "succeeded").toUpperCase(),
					amount:
						typeof pAny.total_amount === "number"
							? pAny.total_amount / 100
							: null,
					currency: pAny.currency ? String(pAny.currency).toUpperCase() : "INR",
					referenceId: pid,
				});
			}
		} catch {
			// Fall back to local DB records cleanly
		}
	}

	for (const ev of events) {
		if (seenIds.has(ev.eventId)) continue;
		seenIds.add(ev.eventId);
		let parsedAmount: number | null = null;
		let parsedCurrency: string | null = null;
		try {
			const raw = JSON.parse(ev.payload) as Record<string, any>;
			const amt = raw?.data?.total_amount ?? raw?.total_amount ?? raw?.amount;
			if (typeof amt === "number") parsedAmount = amt / 100;
			parsedCurrency =
				raw?.data?.currency ??
				raw?.currency ??
				(ev.gateway === "RAZORPAY" ? "INR" : null);
		} catch {
			// Ignore unparseable payload
		}

		items.push({
			id: ev.id,
			date: ev.processedAt.toISOString(),
			gateway: ev.gateway,
			eventType: ev.eventType,
			status: ev.status,
			amount: parsedAmount,
			currency: parsedCurrency,
			referenceId: ev.eventId,
		});
	}

	return items.sort(
		(a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
	);
}

/**
 * Ingests platform SaaS billing webhooks from Dodo Payments and synchronizes tenant quotas,
 * subscription statuses, and team limits.
 */
export async function handlePlatformBillingWebhook(
	db: PostgresJsDatabase<typeof schema>,
	event: PlatformBillingWebhookEvent,
): Promise<{ success: boolean; handled: boolean; updatedPlan?: string }> {
	const orgId = event.data.metadata?.organizationId;
	const planId = event.data.metadata?.planId;
	const customerId = event.data.customer_id || event.data.customer?.customer_id;
	const subscriptionId = event.data.subscription_id;

	if (!orgId) {
		return { success: false, handled: false };
	}

	switch (event.event_type) {
		case "subscription.active":
		case "subscription.renewed":
		case "subscription.plan_changed":
		case "payment.succeeded": {
			// 1. Resolve target subscription plan to read quotas
			let targetPlan = null;
			if (planId) {
				targetPlan = await db.query.subscriptionPlans.findFirst({
					where: eq(subscriptionPlans.id, planId),
				});
			}

			// Fallback: lookup via billing.dodo_product_map or plan metadata
			if (!targetPlan && event.data.product_id) {
				const dodoMap = await getSystemConfig<
					Record<
						string,
						{ monthlyProductId?: string; yearlyProductId?: string }
					>
				>(db, "billing.dodo_product_map", {});
				const matchedPlanId = Object.entries(dodoMap).find(
					([, entry]) =>
						entry.monthlyProductId === event.data.product_id ||
						entry.yearlyProductId === event.data.product_id,
				)?.[0];

				if (matchedPlanId) {
					targetPlan = await db.query.subscriptionPlans.findFirst({
						where: eq(subscriptionPlans.id, matchedPlanId),
					});
				}

				if (!targetPlan) {
					const allPlans = await db.query.subscriptionPlans.findMany();
					targetPlan =
						allPlans.find((p) => {
							const meta =
								((p as Record<string, unknown>).metadata as Record<
									string,
									unknown
								>) || {};
							return meta.dodoProductId === event.data.product_id;
						}) || null;
				}
			}

			// 2. Synchronize organization quotas and plan tier
			const updatePayload: Record<string, unknown> = {
				status: "ACTIVE",
			};

			if (targetPlan) {
				const planAny = targetPlan as Record<string, unknown>;
				updatePayload.planId = targetPlan.id;
				updatePayload.plan = targetPlan.name;
				updatePayload.maxContacts = targetPlan.maxContacts;
				updatePayload.maxInvoices = planAny.maxInvoices;
				updatePayload.maxAutomationsMonthly = planAny.maxAutomationsMonthly;
				updatePayload.maxTeamSeats = planAny.maxTeamSeats;
				updatePayload.maxStorageMb = planAny.maxStorageMb;
			}

			if (customerId) {
				updatePayload.dodoCustomerId = customerId;
			}

			await db
				.update(organizations)
				.set(updatePayload as any)
				.where(eq(organizations.id, orgId));

			// 3. Upsert active subscription record
			const existingSub = await db.query.subscriptions.findFirst({
				where: eq(subscriptions.organizationId, orgId),
			});

			const nextBilling = event.data.next_billing_date
				? new Date(event.data.next_billing_date)
				: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

			if (existingSub) {
				const existingSubAny = existingSub as Record<string, unknown>;
				await db
					.update(subscriptions)
					.set({
						status: "ACTIVE",
						currentPeriodEnd: nextBilling,
						planId: targetPlan?.id || existingSub.planId,
						dodoSubscriptionId:
							subscriptionId || existingSubAny.dodoSubscriptionId,
						dodoCustomerId: customerId || existingSubAny.dodoCustomerId,
					} as any)
					.where(eq(subscriptions.id, existingSub.id));
			} else if (targetPlan) {
				await db.insert(subscriptions).values({
					organizationId: orgId,
					planId: targetPlan.id,
					status: "ACTIVE",
					currentPeriodStart: new Date(),
					currentPeriodEnd: nextBilling,
					dodoSubscriptionId: subscriptionId,
					dodoCustomerId: customerId,
				} as any);
			}

			// 4. Emit domain event on event bus
			try {
				await emitDomainEvent(db, {
					type: "subscription.active",
					organizationId: orgId,
					targetEntityId: orgId,
					payload: {
						planId: targetPlan?.id,
						planName: targetPlan?.name,
						subscriptionId,
						customerId,
					},
				});
			} catch (e) {
				console.warn("[PlatformBilling] Could not emit domain event:", e);
			}

			return {
				success: true,
				handled: true,
				updatedPlan: targetPlan?.name,
			};
		}

		case "subscription.cancelled": {
			await db
				.update(subscriptions)
				.set({ status: "CANCELED" })
				.where(eq(subscriptions.organizationId, orgId));

			try {
				await emitDomainEvent(db, {
					type: "subscription.cancelled",
					organizationId: orgId,
					targetEntityId: orgId,
					payload: { subscriptionId },
				});
			} catch (e) {
				console.warn("[PlatformBilling] Could not emit domain event:", e);
			}

			return { success: true, handled: true };
		}

		case "payment.failed":
		case "subscription.on_hold": {
			await db
				.update(subscriptions)
				.set({ status: "PAST_DUE" })
				.where(eq(subscriptions.organizationId, orgId));
			return { success: true, handled: true };
		}

		default:
			return { success: true, handled: false };
	}
}
