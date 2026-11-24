import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { FEATURE_REGISTRY } from "~/lib/features/registry";
import {
	ATTRIBUTION_COOKIE_NAME,
	parseAttributionCookie,
} from "~/lib/seo/attribution-cookie";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { seedStarterWorkspaceData } from "~/server/api/services/starter-seeder";
import {
	contacts,
	organizationMembers,
	organizations,
	products,
	tenantAttributions,
	users,
} from "~/server/db/schema";

export const onboardingRouter = createTRPCRouter({
	getStatus: protectedProcedure.query(async ({ ctx }) => {
		const user = await ctx.db.query.users.findFirst({
			where: eq(users.id, ctx.session.user.id),
		});
		return {
			onboardingComplete: user?.onboardingComplete ?? false,
			hasSeenWelcome: user?.hasSeenWelcome ?? false,
		};
	}),

	markWelcomeSeen: protectedProcedure.mutation(async ({ ctx }) => {
		await ctx.db
			.update(users)
			.set({ hasSeenWelcome: true })
			.where(eq(users.id, ctx.session.user.id));
		return { success: true };
	}),

	getSetupProgress: protectedProcedure.query(async ({ ctx }) => {
		// Get user and member org
		const user = await ctx.db.query.users.findFirst({
			where: eq(users.id, ctx.session.user.id),
		});
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});

		let hasProducts = false;
		let hasLeads = false;

		if (member?.organizationId) {
			// Check if they have created any products
			const productsList = await ctx.db.query.products.findMany({
				where: eq(products.organizationId, member.organizationId),
				limit: 1,
			});
			hasProducts = productsList.length > 0;

			// Check if they have created any contacts
			const contactsList = await ctx.db.query.contacts.findMany({
				where: eq(contacts.organizationId, member.organizationId),
				limit: 1,
			});
			hasLeads = contactsList.length > 0;
		}

		const hasProfile = !!(user?.name && user?.phone);

		return {
			hasSeenWelcome: user?.hasSeenWelcome ?? false,
			steps: {
				profile: hasProfile,
				products: hasProducts,
				leads: hasLeads,
			},
			isFullyComplete: hasProfile && hasProducts && hasLeads,
		};
	}),

	completeOnboarding: protectedProcedure
		.input(
			z.object({
				name: z.string().min(1),
				displayName: z.string().optional(),
				teamSize: z.string().min(1),
				website: z.string().optional(),
				phone: z.string().min(1),
				countryCode: z.string().min(1),
				country: z.string().min(1),
				currency: z.string().min(1),
				hasGst: z.boolean(),
				gstin: z.string().optional(),
				businessPan: z.string().optional(),
				useCases: z.array(z.string()),
				businessType: z.string().min(1),
				addressStreet: z.string().min(1),
				addressCity: z.string().min(1),
				addressState: z.string().min(1),
				addressPincode: z.string().min(1),
				attribution: z
					.object({
						source: z.string().optional(),
						feature: z.string().optional(),
						vertical: z.string().optional(),
						campaign: z.string().optional(),
						medium: z.string().optional(),
						referrer: z.string().optional(),
						landingPath: z.string().optional(),
					})
					.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const slug =
				input.name.toLowerCase().replace(/[^a-z0-9]/g, "-") +
				"-" +
				Date.now().toString().slice(-4);

			// 1. Resolve attribution from input or fallback to devfinity_attr cookie
			let resolvedAttribution = input.attribution;
			let cookieStore: Awaited<ReturnType<typeof cookies>> | null = null;
			try {
				cookieStore = await cookies();
				if (!resolvedAttribution?.feature && !resolvedAttribution?.vertical) {
					const cookieVal = cookieStore.get(ATTRIBUTION_COOKIE_NAME)?.value;
					const parsed = parseAttributionCookie(cookieVal);
					if (parsed) {
						resolvedAttribution = parsed;
					}
				}
			} catch {
				// Cookies context unavailable (e.g. in standalone test runner)
			}

			const [org] = await ctx.db
				.insert(organizations)
				.values({
					name: input.name,
					slug,
					displayName: input.displayName,
					teamSize: input.teamSize,
					website: input.website,
					phone: input.phone,
					countryCode: input.countryCode,
					phoneVerified: true, // Mocked for now
					country: input.country,
					currency: input.currency,
					hasGst: input.hasGst,
					gstin: input.gstin,
					businessPan: input.businessPan,
					useCases: JSON.stringify(input.useCases),
					businessType: input.businessType,
					addressStreet: input.addressStreet,
					addressCity: input.addressCity,
					addressState: input.addressState,
					addressPincode: input.addressPincode,
				})
				.returning();

			if (!org) {
				throw new Error("Failed to create organization");
			}

			const orgId = org.id;

			// 2. Link user to organization as OWNER
			await ctx.db.insert(organizationMembers).values({
				organizationId: orgId,
				userId: ctx.session.user.id,
				role: "OWNER",
			});

			// 3. Persist tenant acquisition attribution if present
			if (resolvedAttribution) {
				await ctx.db.insert(tenantAttributions).values({
					organizationId: orgId,
					source: resolvedAttribution.source || "direct",
					feature: resolvedAttribution.feature,
					vertical: resolvedAttribution.vertical,
					campaign: resolvedAttribution.campaign,
					medium: resolvedAttribution.medium,
					referrer: resolvedAttribution.referrer,
					landingPath: resolvedAttribution.landingPath,
				});
			}

			// 4. Provision default Free subscription & seed starter workspace records
			await seedStarterWorkspaceData(ctx.db, orgId, {
				vertical: resolvedAttribution?.vertical,
				feature: resolvedAttribution?.feature,
				userEmail: ctx.session.user.email ?? undefined,
				userName: ctx.session.user.name ?? undefined,
			});

			// 5. Clear devfinity_attr cookie once persisted
			if (cookieStore) {
				try {
					cookieStore.set({
						name: ATTRIBUTION_COOKIE_NAME,
						value: "",
						httpOnly: true,
						sameSite: "lax",
						secure: process.env.NODE_ENV === "production",
						path: "/",
						maxAge: 0,
					});
				} catch {
					// Ignore cookie clear errors
				}
			}

			// 6. Mark user as onboarded
			await ctx.db
				.update(users)
				.set({ onboardingComplete: true })
				.where(eq(users.id, ctx.session.user.id));

			// 7. Calculate deep-link redirect target
			let requestedFeature = resolvedAttribution?.feature;
			if (requestedFeature === "quotations") {
				requestedFeature = "quotes";
			}
			const isFeatureValid =
				requestedFeature &&
				FEATURE_REGISTRY[requestedFeature]?.defaultEnabled;
			const redirectUrl = isFeatureValid
				? `/dashboard/${requestedFeature}`
				: "/dashboard";

			return { success: true, organizationId: orgId, redirectUrl };
		}),
});
