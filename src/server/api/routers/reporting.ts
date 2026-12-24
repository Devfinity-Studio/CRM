import { subMonths } from "date-fns";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import {
	createTRPCRouter,
	entitlementProcedure,
	tenantProcedure,
} from "~/server/api/trpc";
import {
	adCampaigns,
	deals,
	invoices,
	organizations,
	payments,
} from "~/server/db/schema";
import {
	classifyGstr1Invoices,
	type Gstr1InvoiceInput,
	toGstr1Csv,
	toGstr1Json,
	toSalesRegisterCsv,
} from "~/server/finance/gstr1-export";

export const reportingRouter = createTRPCRouter({
	getDashboardMetrics: tenantProcedure.query(async ({ ctx }) => {
		const orgId = ctx.tenant.id;

		// 1. Financial Metrics via SQL aggregations (in organization's baseCurrency)
		const [paymentAgg] = await ctx.db
			.select({
				totalRevenue: sql<number>`cast(coalesce(sum(coalesce(cast(${payments.baseCurrencyTotal} as double precision) * 100, ${payments.amount})), 0) as integer)`,
			})
			.from(payments)
			.where(eq(payments.organizationId, orgId));

		const [outstandingAgg] = await ctx.db
			.select({
				outstandingBalance: sql<number>`cast(coalesce(sum(${invoices.balanceDue} * coalesce(cast(${invoices.exchangeRate} as double precision), 1)), 0) as integer)`,
			})
			.from(invoices)
			.where(
				and(
					eq(invoices.organizationId, orgId),
					inArray(invoices.status, ["SENT", "OVERDUE", "PARTIALLY_PAID"]),
				),
			);

		const totalRevenue = Number(paymentAgg?.totalRevenue ?? 0);
		const outstandingBalance = Number(outstandingAgg?.outstandingBalance ?? 0);

		// 2. Sales Pipeline via SQL aggregations
		const [dealAgg] = await ctx.db
			.select({
				totalDeals: sql<number>`cast(count(${deals.id}) as integer)`,
				closedWon: sql<number>`cast(coalesce(sum(case when ${deals.status} = 'WON' then 1 else 0 end), 0) as integer)`,
			})
			.from(deals)
			.where(eq(deals.organizationId, orgId));

		const totalDeals = Number(dealAgg?.totalDeals ?? 0);
		const closedWon = Number(dealAgg?.closedWon ?? 0);
		const winRate = totalDeals > 0 ? (closedWon / totalDeals) * 100 : 0;

		// 3. Marketing ROI via SQL aggregations
		const [adAgg] = await ctx.db
			.select({
				totalAdSpend: sql<number>`cast(coalesce(sum(${adCampaigns.spend}), 0) as integer)`,
				totalLeads: sql<number>`cast(coalesce(sum(${adCampaigns.conversions}), 0) as integer)`,
			})
			.from(adCampaigns)
			.where(eq(adCampaigns.organizationId, orgId));

		const totalAdSpend = Number(adAgg?.totalAdSpend ?? 0);
		const totalLeads = Number(adAgg?.totalLeads ?? 0);
		const cpl = totalLeads > 0 ? totalAdSpend / totalLeads : 0;

		// 4. Real Monthly Revenue & Expected Pipeline Chart Data (last 6 months via SQL GROUP BY)
		const sixMonthsAgo = subMonths(new Date(), 6);
		const monthlyRevenueRows = await ctx.db
			.select({
				month: sql<string>`to_char(date_trunc('month', ${payments.paymentDate}), 'Mon')`,
				monthKey: sql<string>`to_char(date_trunc('month', ${payments.paymentDate}), 'YYYY-MM')`,
				revenue: sql<number>`cast(coalesce(sum(coalesce(cast(${payments.baseCurrencyTotal} as double precision) * 100, ${payments.amount})), 0) as integer)`,
			})
			.from(payments)
			.where(
				and(
					eq(payments.organizationId, orgId),
					gte(payments.paymentDate, sixMonthsAgo),
				),
			)
			.groupBy(sql`date_trunc('month', ${payments.paymentDate})`)
			.orderBy(sql`date_trunc('month', ${payments.paymentDate})`);

		const monthlyExpectedRows = await ctx.db
			.select({
				monthKey: sql<string>`to_char(date_trunc('month', ${invoices.dueDate}), 'YYYY-MM')`,
				expected: sql<number>`cast(coalesce(sum(${invoices.totalAmount}), 0) as integer)`,
			})
			.from(invoices)
			.where(
				and(
					eq(invoices.organizationId, orgId),
					gte(invoices.dueDate, sixMonthsAgo),
				),
			)
			.groupBy(sql`date_trunc('month', ${invoices.dueDate})`);

		const expectedByMonth = new Map(
			monthlyExpectedRows.map((r) => [r.monthKey, Number(r.expected ?? 0)]),
		);

		const chartData = monthlyRevenueRows.map((r) => ({
			month: r.month,
			revenue: Math.round(Number(r.revenue ?? 0) / 100),
			expected: Math.round((expectedByMonth.get(r.monthKey) ?? 0) / 100),
		}));

		return {
			financials: {
				totalRevenue,
				outstandingBalance,
			},
			sales: {
				totalDeals,
				winRate,
			},
			marketing: {
				totalAdSpend,
				totalLeads,
				cpl,
			},
			chartData,
		};
	}),

	getAccountingReports: entitlementProcedure("accounting_reports")
		.input(
			z.object({
				startDate: z.date(),
				endDate: z.date(),
			}),
		)
		.query(async ({ ctx, input }) => {
			const orgId = ctx.tenant.id;
			const org = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, orgId),
			});
			if (!org) {
				throw new Error("Organization not found");
			}

			const rows = await ctx.db.query.invoices.findMany({
				where: and(
					eq(invoices.organizationId, orgId),
					gte(invoices.createdAt, input.startDate),
					lte(invoices.createdAt, input.endDate),
				),
				with: {
					company: true,
				},
			});

			const report = classifyGstr1Invoices({
				organization: org,
				invoices: rows as unknown as Gstr1InvoiceInput[],
				startDate: input.startDate,
				endDate: input.endDate,
			});

			return {
				baseCurrency: (org.baseCurrency || "INR").toUpperCase(),
				report,
				gstr1Json: toGstr1Json(report),
				gstr1Csv: toGstr1Csv(report),
				salesRegisterCsv: toSalesRegisterCsv(
					rows as unknown as Gstr1InvoiceInput[],
					org.addressState || "",
				),
			};
		}),
});
