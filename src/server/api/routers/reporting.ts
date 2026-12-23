import { subMonths } from "date-fns";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { createTRPCRouter, tenantProcedure } from "~/server/api/trpc";
import { adCampaigns, deals, invoices, payments } from "~/server/db/schema";

export const reportingRouter = createTRPCRouter({
	getDashboardMetrics: tenantProcedure.query(async ({ ctx }) => {
		const orgId = ctx.tenant.id;

		// 1. Financial Metrics via SQL aggregations
		const [paymentAgg] = await ctx.db
			.select({
				totalRevenue: sql<number>`cast(coalesce(sum(${payments.amount}), 0) as integer)`,
			})
			.from(payments)
			.where(eq(payments.organizationId, orgId));

		const [outstandingAgg] = await ctx.db
			.select({
				outstandingBalance: sql<number>`cast(coalesce(sum(${invoices.balanceDue}), 0) as integer)`,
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
				revenue: sql<number>`cast(coalesce(sum(${payments.amount}), 0) as integer)`,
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
});
