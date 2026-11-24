import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock next/headers cookies
const mockCookieStore = {
	get: vi.fn(),
	set: vi.fn(),
	delete: vi.fn(),
};

vi.mock("next/headers", () => ({
	cookies: vi.fn(async () => mockCookieStore),
}));

// Mock auth before importing appRouter
vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

// Mock DB
vi.mock("~/server/db", () => ({
	db: {
		select: vi.fn(),
		update: vi.fn(),
		insert: vi.fn(),
		query: {
			users: { findFirst: vi.fn() },
			organizationMembers: { findFirst: vi.fn() },
			subscriptionPlans: { findFirst: vi.fn() },
			subscriptions: { findFirst: vi.fn() },
			tenantAttributions: { findFirst: vi.fn() },
		},
	},
}));

import { appRouter } from "~/server/api/root";
import { db } from "~/server/db";
import {
	ATTRIBUTION_COOKIE_NAME,
	parseAttributionCookie,
	serializeAttributionCookie,
} from "~/lib/seo/attribution-cookie";

describe("Onboarding Acquisition Attribution & Starter Provisioning", () => {
	const mockUser = {
		id: "user-dev-999",
		email: "founder@agency.io",
		name: "Jordan Lee",
		systemRole: "USER" as const,
		organizationId: "org-starter-1",
	};

	const createCaller = appRouter.createCaller;

	beforeEach(() => {
		vi.clearAllMocks();
		mockCookieStore.get.mockReturnValue(undefined);
	});

	describe("Attribution Cookie Utilities", () => {
		it("serializes and parses attribution cookie payloads cleanly", () => {
			const payload = {
				source: "seo",
				feature: "invoicing",
				vertical: "tech-agencies",
				campaign: "winter26",
				medium: "organic",
				landingPath: "/solutions/invoicing/tech-agencies",
			};

			const serialized = serializeAttributionCookie(payload);
			expect(typeof serialized).toBe("string");

			const parsed = parseAttributionCookie(serialized);
			expect(parsed).toEqual(payload);
		});

		it("safely handles null, undefined, and corrupt cookie strings", () => {
			expect(parseAttributionCookie(null)).toBeNull();
			expect(parseAttributionCookie(undefined)).toBeNull();
			expect(parseAttributionCookie("invalid-not-json")).toBeNull();
		});
	});

	describe("completeOnboarding with Attribution", () => {
		const baseInput = {
			name: "Jordan Agency",
			displayName: "Jordan Agency Group",
			teamSize: "5-10",
			phone: "+1 555-0199",
			countryCode: "+1",
			country: "United States",
			currency: "USD",
			hasGst: false,
			useCases: ["crm", "invoicing"],
			businessType: "Software Agency",
			addressStreet: "123 Tech Boulevard",
			addressCity: "San Francisco",
			addressState: "CA",
			addressPincode: "94107",
		};

		it("persists explicit input attribution and deep-links to feature route", async () => {
			const insertedOrg = { id: "org-new-123", name: "Jordan Agency", slug: "jordan-agency-9999" };
			const insertedMember = { id: "mem-123", organizationId: "org-new-123", userId: mockUser.id };

			const insertCalls: any[] = [];
			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.insert as any).mockImplementation((table: any) => ({
				values: vi.fn((vals) => {
					insertCalls.push({ table, vals });
					return {
						returning: vi.fn().mockResolvedValue([insertedOrg]),
						then: (resolve: any) => resolve([insertedOrg]),
					};
				}),
			}));

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.update as any).mockReturnValue({
				set: vi.fn().mockReturnValue({
					where: vi.fn().mockResolvedValue([{ id: mockUser.id }]),
				}),
			});

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.query.subscriptionPlans.findFirst as any).mockResolvedValue({
				id: "plan-free-1",
				code: "FREE",
				name: "Free Starter Tier",
			});

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.query.subscriptions.findFirst as any).mockResolvedValue(null);

			const caller = createCaller({
				session: {
					user: mockUser,
					expires: new Date(Date.now() + 86400000).toISOString(),
				},
				db,
				headers: new Headers(),
			});

			const result = await caller.onboarding.completeOnboarding({
				...baseInput,
				attribution: {
					source: "seo",
					feature: "invoicing",
					vertical: "tech-agencies",
					campaign: "launch",
				},
			});

			expect(result.success).toBe(true);
			expect(result.organizationId).toBe("org-new-123");
			expect(result.redirectUrl).toBe("/dashboard/invoicing");

			// Verify tenantAttributions was inserted
			const attributionInsert = insertCalls.find((call) => call.vals?.source === "seo");
			expect(attributionInsert).toBeDefined();
			expect(attributionInsert.vals.feature).toBe("invoicing");
			expect(attributionInsert.vals.vertical).toBe("tech-agencies");
		});

		it("falls back to reading devfinity_attr cookie when input attribution is absent", async () => {
			const insertedOrg = { id: "org-cookie-456", name: "Jordan Agency", slug: "jordan-agency-8888" };
			const insertCalls: any[] = [];

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.insert as any).mockImplementation((table: any) => ({
				values: vi.fn((vals) => {
					insertCalls.push({ table, vals });
					return {
						returning: vi.fn().mockResolvedValue([insertedOrg]),
						then: (resolve: any) => resolve([insertedOrg]),
					};
				}),
			}));

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.update as any).mockReturnValue({
				set: vi.fn().mockReturnValue({
					where: vi.fn().mockResolvedValue([{ id: mockUser.id }]),
				}),
			});

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.query.subscriptionPlans.findFirst as any).mockResolvedValue({
				id: "plan-free-1",
				code: "FREE",
				name: "Free Starter Tier",
			});

			// Mock cookie presence
			mockCookieStore.get.mockReturnValue({
				value: serializeAttributionCookie({
					source: "seo",
					feature: "quotations",
					vertical: "consultancies",
				}),
			});

			const caller = createCaller({
				session: {
					user: mockUser,
					expires: new Date(Date.now() + 86400000).toISOString(),
				},
				db,
				headers: new Headers(),
			});

			const result = await caller.onboarding.completeOnboarding(baseInput);

			expect(result.success).toBe(true);
			expect(result.redirectUrl).toBe("/dashboard/quotes");

			const attributionInsert = insertCalls.find(
				(call) => call.vals?.feature === "quotations" && call.vals?.vertical === "consultancies",
			);
			expect(attributionInsert).toBeDefined();
		});

		it("falls back to /dashboard when feature parameter is invalid or disabled", async () => {
			const insertedOrg = { id: "org-fallback-789", name: "Jordan Agency", slug: "jordan-agency-7777" };

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.insert as any).mockImplementation(() => ({
				values: vi.fn(() => ({
					returning: vi.fn().mockResolvedValue([insertedOrg]),
					then: (resolve: any) => resolve([insertedOrg]),
				})),
			}));

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.update as any).mockReturnValue({
				set: vi.fn().mockReturnValue({
					where: vi.fn().mockResolvedValue([{ id: mockUser.id }]),
				}),
			});

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			(db.query.subscriptionPlans.findFirst as any).mockResolvedValue({
				id: "plan-free-1",
				code: "FREE",
			});

			const caller = createCaller({
				session: {
					user: mockUser,
					expires: new Date(Date.now() + 86400000).toISOString(),
				},
				db,
				headers: new Headers(),
			});

			const result = await caller.onboarding.completeOnboarding({
				...baseInput,
				attribution: {
					source: "direct",
					feature: "non_existent_feature_xyz",
				},
			});

			expect(result.success).toBe(true);
			expect(result.redirectUrl).toBe("/dashboard");
		});
	});
});
