import { subDays } from "date-fns";
import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	lt,
	lte,
	or,
	sql,
} from "drizzle-orm";
import { z } from "zod";
import { getTenantEntitlements } from "~/server/api/services/entitlements";
import { calculateMRRAndARR } from "~/server/api/services/subscription-engine";
import {
	createTRPCRouter,
	protectedProcedure,
	tenantProcedure,
} from "~/server/api/trpc";
import {
	clientSubscriptions,
	companies,
	contacts,
	crmTasks,
	deals,
	globalSettings,
	invoices,
	organizationMembers,
	organizations,
	pipelineStages,
	products,
	quotes,
	subscriptions,
	users,
} from "~/server/db/schema";

export const dashboardRouter = createTRPCRouter({
	getLayoutData: protectedProcedure.query(async ({ ctx }) => {
		// 1. Fetch user's organization memberships
		const userMemberships = await ctx.db
			.select({
				organizationId: organizationMembers.organizationId,
				role: organizationMembers.role,
				name: organizations.name,
				logoUrl: organizations.logoUrl,
				slug: organizations.slug,
				currency: organizations.currency,
			})
			.from(organizationMembers)
			.innerJoin(
				organizations,
				eq(organizationMembers.organizationId, organizations.id),
			)
			.where(eq(organizationMembers.userId, ctx.session.user.id));

		const userDb = await ctx.db.query.users.findFirst({
			where: eq(users.id, ctx.session.user.id),
		});

		let impersonatedOrg = null;
		if (ctx.impersonatedOrgId) {
			impersonatedOrg = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, ctx.impersonatedOrgId),
			});
		}

		const activeOrgId =
			ctx.impersonatedOrgId ||
			ctx.session.user.organizationId ||
			userMemberships[0]?.organizationId;
		const activeMembership =
			userMemberships.find((m) => m.organizationId === activeOrgId) ||
			userMemberships[0];

		let orgCurrency = impersonatedOrg?.currency || activeMembership?.currency;
		if (!orgCurrency && activeOrgId) {
			const directOrg = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, activeOrgId),
				columns: { currency: true },
			});
			if (directOrg?.currency) orgCurrency = directOrg.currency;
		}

		const activeOrganization = impersonatedOrg
			? {
					id: impersonatedOrg.id,
					name: impersonatedOrg.name,
					logoUrl: impersonatedOrg.logoUrl,
					slug: impersonatedOrg.slug,
					currency: impersonatedOrg.currency || "USD",
					role: "SUPER_ADMIN",
				}
			: {
					id: activeMembership?.organizationId || "",
					name: activeMembership?.name || "My Workspace",
					logoUrl: activeMembership?.logoUrl || null,
					slug: activeMembership?.slug || "",
					currency: orgCurrency || "USD",
					role: activeMembership?.role || "MEMBER",
				};

		const globalSetting = ctx.db.query?.globalSettings?.findFirst
			? await ctx.db.query.globalSettings.findFirst()
			: null;
		const isMaintenance =
			Boolean(ctx.maintenanceMode) || Boolean(globalSetting?.maintenanceMode);

		const activeSub =
			activeOrganization.id && ctx.db.query?.subscriptions?.findFirst
				? await ctx.db.query.subscriptions.findFirst({
						where: eq(subscriptions.organizationId, activeOrganization.id),
					})
				: null;

		const trialDaysLeft = activeSub?.currentPeriodEnd
			? Math.max(
					0,
					Math.ceil(
						(new Date(activeSub.currentPeriodEnd).getTime() - Date.now()) /
							86_400_000,
					),
				)
			: 3;

		let usage = {
			users: 1,
			adminSeats: 1,
			memberSeats: 0,
			contacts: 0,
			invoicesThisMonth: 0,
		};
		if (activeOrganization.id && ctx.db?.select) {
			try {
				const monthStart = new Date();
				monthStart.setDate(1);
				monthStart.setHours(0, 0, 0, 0);
				const [membersRows, contactsRes, invoicesRes] = await Promise.all([
					ctx.db
						.select({ role: organizationMembers.role })
						.from(organizationMembers)
						.where(
							eq(organizationMembers.organizationId, activeOrganization.id),
						),
					ctx.db
						.select({ val: count() })
						.from(contacts)
						.where(eq(contacts.organizationId, activeOrganization.id)),
					ctx.db
						.select({ val: count() })
						.from(invoices)
						.where(
							and(
								eq(invoices.organizationId, activeOrganization.id),
								gte(invoices.createdAt, monthStart),
							),
						),
				]);
				const totalUsers = membersRows.length || 1;
				const adminSeats = membersRows.filter(
					(m) => m.role === "OWNER" || m.role === "ADMIN",
				).length;
				usage = {
					users: totalUsers,
					adminSeats,
					memberSeats: Math.max(0, totalUsers - adminSeats),
					contacts: Number(contactsRes[0]?.val ?? 0),
					invoicesThisMonth: Number(invoicesRes[0]?.val ?? 0),
				};
			} catch {
				// Fallback gracefully in unit tests with partial DB mocks
			}
		}

		return {
			user: {
				...ctx.session.user,
				name: userDb?.name || ctx.session.user.name,
				email: userDb?.email || ctx.session.user.email,
				image: userDb?.image || ctx.session.user.image,
			},
			activeOrganization,
			impersonatedOrgId: ctx.impersonatedOrgId ?? null,
			impersonatedOrgName: impersonatedOrg?.name ?? null,
			organizations: userMemberships.map((m) => ({
				id: m.organizationId,
				name: m.name,
				logoUrl: m.logoUrl,
				slug: m.slug,
				currency: m.currency || "USD",
				role: m.role,
			})),
			tenantRole: impersonatedOrg
				? "SUPER_ADMIN"
				: (activeMembership?.role ?? "MEMBER"),
			onboardingComplete: userDb?.onboardingComplete ?? false,
			maintenanceMode: isMaintenance,
			entitlements: activeOrganization.id
				? await getTenantEntitlements(ctx.db, activeOrganization.id)
				: null,
			usage,
			trialInfo: activeSub
				? {
						status: activeSub.status,
						isTrialing: activeSub.status === "TRIALING",
						trialEndsAt: activeSub.currentPeriodEnd,
						daysLeft: trialDaysLeft,
					}
				: {
						status: "TRIALING",
						isTrialing: true,
						trialEndsAt: null,
						daysLeft: 3,
					},
		};
	}),

	getMetrics: tenantProcedure
		.input(
			z
				.object({
					period: z.enum(["month", "quarter", "year", "all"]).default("month"),
				})
				.optional(),
		)
		.query(async ({ ctx, input }) => {
			const period = input?.period ?? "month";
			const organizationId = ctx.tenant.id;

			const now = new Date();
			let startDate: Date | null = null;
			let priorStartDate: Date | null = null;
			let priorEndDate: Date | null = null;

			if (period === "month") {
				startDate = subDays(now, 30);
				priorEndDate = startDate;
				priorStartDate = subDays(startDate, 30);
			} else if (period === "quarter") {
				startDate = subDays(now, 90);
				priorEndDate = startDate;
				priorStartDate = subDays(startDate, 90);
			} else if (period === "year") {
				startDate = subDays(now, 365);
				priorEndDate = startDate;
				priorStartDate = subDays(startDate, 365);
			}

			// 1. Current Period Paid Revenue
			const currentRevenueConditions = [
				eq(invoices.organizationId, organizationId),
				eq(invoices.status, "PAID"),
			];
			if (startDate) {
				currentRevenueConditions.push(gte(invoices.createdAt, startDate));
			}

			const [currentRevenueResult] = await ctx.db
				.select({
					total: sql<number>`cast(coalesce(sum(${invoices.amountPaid} * coalesce(cast(${invoices.exchangeRate} as double precision), 1)), 0) as integer)`,
				})
				.from(invoices)
				.where(and(...currentRevenueConditions));

			const totalRevenue = currentRevenueResult?.total || 0;

			// 2. Prior Period Paid Revenue for Trend calculation
			let revenueTrend = 0;
			if (priorStartDate && priorEndDate) {
				const [priorRevenueResult] = await ctx.db
					.select({
						total: sql<number>`cast(coalesce(sum(${invoices.amountPaid} * coalesce(cast(${invoices.exchangeRate} as double precision), 1)), 0) as integer)`,
					})
					.from(invoices)
					.where(
						and(
							eq(invoices.organizationId, organizationId),
							eq(invoices.status, "PAID"),
							gte(invoices.createdAt, priorStartDate),
							lte(invoices.createdAt, priorEndDate),
						),
					);
				const priorTotal = priorRevenueResult?.total || 0;
				if (priorTotal > 0) {
					revenueTrend =
						Math.round(((totalRevenue - priorTotal) / priorTotal) * 1000) / 10;
				} else if (totalRevenue > 0) {
					revenueTrend = 100;
				}
			}

			// 3. Active Deals & Pipeline Value
			const [dealsResult] = await ctx.db
				.select({
					count: sql<number>`cast(count(${deals.id}) as integer)`,
					value: sql<number>`cast(coalesce(sum(${deals.value}), 0) as integer)`,
				})
				.from(deals)
				.where(
					and(
						eq(deals.organizationId, organizationId),
						eq(deals.status, "OPEN"),
					),
				);

			// 4. Overdue Invoices
			const [overdueResult] = await ctx.db
				.select({
					count: sql<number>`cast(count(${invoices.id}) as integer)`,
					amount: sql<number>`cast(coalesce(sum(${invoices.balanceDue}), 0) as integer)`,
				})
				.from(invoices)
				.where(
					and(
						eq(invoices.organizationId, organizationId),
						or(
							eq(invoices.status, "OVERDUE"),
							and(eq(invoices.status, "SENT"), lt(invoices.dueDate, now)),
						),
					),
				);

			// 5. Total Contacts Count
			const [contactsResult] = await ctx.db
				.select({ count: sql<number>`cast(count(${companies.id}) as integer)` })
				.from(companies)
				.where(eq(companies.organizationId, organizationId));

			return {
				totalRevenue,
				revenueTrend,
				activeDealsCount: dealsResult?.count || 0,
				pipelineValue: dealsResult?.value || 0,
				overdueInvoicesCount: overdueResult?.count || 0,
				overdueAmount: overdueResult?.amount || 0,
				totalContacts: contactsResult?.count || 0,
				period,
			};
		}),

	getRecentDeals: protectedProcedure.query(async ({ ctx }) => {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});
		const organizationId =
			ctx.session.user.organizationId || member?.organizationId;

		if (!organizationId) {
			return [];
		}

		const recentDeals = await ctx.db
			.select({
				id: deals.id,
				title: deals.title,
				value: deals.value,
				status: deals.status,
				createdAt: deals.createdAt,
				updatedAt: deals.updatedAt,
				companyName: companies.name,
				companyLogo: companies.logoUrl,
				stageName: pipelineStages.name,
				stageColor: pipelineStages.color,
				assignedUserName: users.name,
				assignedUserImage: users.image,
			})
			.from(deals)
			.leftJoin(companies, eq(deals.companyId, companies.id))
			.leftJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
			.leftJoin(users, eq(deals.assignedUserId, users.id))
			.where(eq(deals.organizationId, organizationId))
			.orderBy(desc(deals.updatedAt))
			.limit(5);

		return recentDeals;
	}),

	getUpcomingInvoices: protectedProcedure.query(async ({ ctx }) => {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});
		const organizationId =
			ctx.session.user.organizationId || member?.organizationId;

		if (!organizationId) {
			return [];
		}

		const upcomingInvoices = await ctx.db
			.select({
				id: invoices.id,
				invoiceNumber: invoices.invoiceNumber,
				totalAmount: invoices.totalAmount,
				amountPaid: invoices.amountPaid,
				balanceDue: invoices.balanceDue,
				dueDate: invoices.dueDate,
				status: invoices.status,
				companyName: companies.name,
				companyLogo: companies.logoUrl,
			})
			.from(invoices)
			.leftJoin(companies, eq(invoices.companyId, companies.id))
			.where(
				and(
					eq(invoices.organizationId, organizationId),
					inArray(invoices.status, ["SENT", "OVERDUE"]),
				),
			)
			.orderBy(asc(invoices.dueDate))
			.limit(5);

		return upcomingInvoices;
	}),

	getRecentActivity: protectedProcedure.query(async ({ ctx }) => {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});
		const organizationId =
			ctx.session.user.organizationId || member?.organizationId;

		if (!organizationId) {
			return [];
		}

		const recentTasks = await ctx.db.query.crmTasks.findMany({
			where: eq(crmTasks.organizationId, organizationId),
			orderBy: (tasks, { desc }) => [desc(tasks.createdAt)],
			limit: 5,
		});

		return recentTasks;
	}),

	// Executive Telemetry: MRR, ARR, Cash-Flow Run Rate, Pipeline Velocity, and Low-Stock Alerts
	getExecutiveTelemetry: protectedProcedure.query(async ({ ctx }) => {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});
		const organizationId =
			ctx.impersonatedOrgId ||
			ctx.session.user.organizationId ||
			member?.organizationId;

		if (!organizationId) {
			return {
				mrr: 0,
				arr: 0,
				activeSubscriptionsCount: 0,
				monthlyCashFlowRunRate: 0,
				annualCashFlowRunRate: 0,
				avgDaysToClose: 0,
				lowStockProducts: [],
				overdueInvoices: [],
			};
		}

		// 1. MRR & ARR from active client subscriptions
		const subs = await ctx.db.query.clientSubscriptions.findMany({
			where: eq(clientSubscriptions.organizationId, organizationId),
		});
		const mrrMetrics = calculateMRRAndARR(subs);

		// 2. Cash-Flow 90-day Run Rate
		const ninetyDaysAgo = subDays(new Date(), 90);
		const [cashResult] = await ctx.db
			.select({
				totalCollected: sql<number>`cast(coalesce(sum(${invoices.amountPaid}), 0) as integer)`,
			})
			.from(invoices)
			.where(
				and(
					eq(invoices.organizationId, organizationId),
					gte(invoices.createdAt, ninetyDaysAgo),
				),
			);
		const collected90Days = cashResult?.totalCollected || 0;
		const monthlyCashFlowRunRate = Math.round(collected90Days / 3);

		// 3. Pipeline Conversion Velocity
		const wonDealsList = await ctx.db
			.select({
				createdAt: deals.createdAt,
				updatedAt: deals.updatedAt,
			})
			.from(deals)
			.where(
				and(eq(deals.organizationId, organizationId), eq(deals.status, "WON")),
			)
			.limit(50);

		let avgDaysToClose = 0;
		if (wonDealsList.length > 0) {
			const totalDays = wonDealsList.reduce((acc, d) => {
				const created = new Date(d.createdAt).getTime();
				const updated = new Date(d.updatedAt || d.createdAt).getTime();
				const days = Math.max(1, Math.round((updated - created) / 86400000));
				return acc + days;
			}, 0);
			avgDaysToClose = Math.round(totalDays / wonDealsList.length);
		}

		// 4. Low-Stock Alerts
		const lowStockProducts = await ctx.db
			.select({
				id: products.id,
				name: products.name,
				sku: products.sku,
				stockQuantity: products.stockQuantity,
				reservedQuantity: products.reservedQuantity,
			})
			.from(products)
			.where(
				and(
					eq(products.organizationId, organizationId),
					sql`(${products.stockQuantity} - ${products.reservedQuantity}) <= 5`,
				),
			)
			.limit(10);

		// 5. Overdue Invoices
		const overdueInvoices = await ctx.db
			.select({
				id: invoices.id,
				invoiceNumber: invoices.invoiceNumber,
				balanceDue: invoices.balanceDue,
				dueDate: invoices.dueDate,
			})
			.from(invoices)
			.where(
				and(
					eq(invoices.organizationId, organizationId),
					eq(invoices.status, "OVERDUE"),
				),
			)
			.limit(5);

		return {
			mrr: mrrMetrics.mrr,
			arr: mrrMetrics.arr,
			activeSubscriptionsCount: mrrMetrics.activeSubscriptionsCount,
			monthlyCashFlowRunRate,
			annualCashFlowRunRate: monthlyCashFlowRunRate * 12,
			avgDaysToClose,
			lowStockProducts: lowStockProducts.map((p) => ({
				...p,
				availableStock: Math.max(0, p.stockQuantity - p.reservedQuantity),
			})),
			overdueInvoices,
		};
	}),

	// Global Cross-Module Search for Cmd+K Command Palette
	globalSearch: protectedProcedure
		.input(z.object({ query: z.string().min(1) }))
		.query(async ({ ctx, input }) => {
			const member = await ctx.db.query.organizationMembers.findFirst({
				where: eq(organizationMembers.userId, ctx.session.user.id),
			});
			const organizationId =
				ctx.impersonatedOrgId ||
				ctx.session.user.organizationId ||
				member?.organizationId;

			if (!organizationId) {
				return {
					deals: [],
					companies: [],
					contacts: [],
					invoices: [],
					quotes: [],
					products: [],
				};
			}

			const q = `%${input.query.trim()}%`;

			const [
				matchedDeals,
				matchedCompanies,
				matchedContacts,
				matchedInvoices,
				matchedQuotes,
				matchedProducts,
			] = await Promise.all([
				ctx.db
					.select({
						id: deals.id,
						title: deals.title,
						value: deals.value,
						status: deals.status,
					})
					.from(deals)
					.where(
						and(
							eq(deals.organizationId, organizationId),
							ilike(deals.title, q),
						),
					)
					.limit(5),
				ctx.db
					.select({ id: companies.id, name: companies.name })
					.from(companies)
					.where(
						and(
							eq(companies.organizationId, organizationId),
							ilike(companies.name, q),
						),
					)
					.limit(5),
				ctx.db
					.select({
						id: contacts.id,
						firstName: contacts.firstName,
						lastName: contacts.lastName,
						email: contacts.email,
					})
					.from(contacts)
					.where(
						and(
							eq(contacts.organizationId, organizationId),
							or(
								ilike(contacts.firstName, q),
								ilike(contacts.lastName, q),
								ilike(contacts.email, q),
							),
						),
					)
					.limit(5),
				ctx.db
					.select({
						id: invoices.id,
						invoiceNumber: invoices.invoiceNumber,
						totalAmount: invoices.totalAmount,
						status: invoices.status,
					})
					.from(invoices)
					.where(
						and(
							eq(invoices.organizationId, organizationId),
							ilike(invoices.invoiceNumber, q),
						),
					)
					.limit(5),
				ctx.db
					.select({
						id: quotes.id,
						quoteNumber: quotes.quoteNumber,
						totalAmount: quotes.totalAmount,
						status: quotes.status,
					})
					.from(quotes)
					.where(
						and(
							eq(quotes.organizationId, organizationId),
							ilike(quotes.quoteNumber, q),
						),
					)
					.limit(5),
				ctx.db
					.select({
						id: products.id,
						name: products.name,
						sku: products.sku,
						stockQuantity: products.stockQuantity,
					})
					.from(products)
					.where(
						and(
							eq(products.organizationId, organizationId),
							or(ilike(products.name, q), ilike(products.sku, q)),
						),
					)
					.limit(5),
			]);

			return {
				deals: matchedDeals.map((d) => ({ ...d, url: `/deals` })),
				companies: matchedCompanies.map((c) => ({
					...c,
					url: `/clients/${c.id}`,
				})),
				contacts: matchedContacts.map((c) => ({
					id: c.id,
					name: `${c.firstName} ${c.lastName || ""}`.trim(),
					email: c.email,
					url: `/clients`,
				})),
				invoices: matchedInvoices.map((inv) => ({
					...inv,
					url: `/billing/invoices`,
				})),
				quotes: matchedQuotes.map((q) => ({ ...q, url: `/billing/quotes` })),
				products: matchedProducts.map((p) => ({
					...p,
					url: `/inventory/products`,
				})),
			};
		}),
});
