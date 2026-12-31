import { asc, eq } from "drizzle-orm";
import { autoSyncPlansFromDodo } from "~/server/payments/dodo-plan-sync";
import { db } from "~/server/db";
import { subscriptionPlans } from "~/server/db/schema";
import { autoSyncPlansFromDodo } from "~/server/payments/dodo-plan-sync";

export interface PublicPlanItem {
	id: string;
	name: string;
	code: string;
	description: string;
	priceMonthly: number; // in cents
	priceYearly: number; // in cents
	maxUsers: number;
	maxContacts: number;
}

const FALLBACK_PLANS: PublicPlanItem[] = [
	{
		id: "fallback-free",
		name: "Starter",
		code: "FREE",
		description:
			"Everything solo founders need to manage leads, quotes, and invoices.",
		priceMonthly: 0,
		priceYearly: 0,
		maxUsers: 3,
		maxContacts: 500,
	},
	{
		id: "fallback-pro",
		name: "Pro Growth",
		code: "PRO",
		description:
			"Automated workflows, multi-currency FX, GSTR-1 exports, and online payments.",
		priceMonthly: 2900,
		priceYearly: 29000,
		maxUsers: 15,
		maxContacts: 10000,
	},
	{
		id: "fallback-enterprise",
		name: "Enterprise",
		code: "ENTERPRISE",
		description:
			"Unlimited seats, custom domains, priority SLA, and dedicated controls.",
		priceMonthly: 9900,
		priceYearly: 99000,
		maxUsers: -1,
		maxContacts: -1,
	},
];

export async function getActivePublicPlans(): Promise<PublicPlanItem[]> {
	try {
		await autoSyncPlansFromDodo(db);
		const rows = await db.query.subscriptionPlans.findMany({
			where: eq(subscriptionPlans.isActive, true),
			orderBy: [asc(subscriptionPlans.priceMonthly)],
		});

		if (!rows || rows.length === 0) {
			return FALLBACK_PLANS;
		}

		return rows.map((p) => ({
			id: p.id,
			name: p.name,
			code: p.code,
			description:
				p.description || "Full multi-tenant CRM & billing workspace.",
			priceMonthly: p.priceMonthly,
			priceYearly: p.priceYearly,
			maxUsers: p.maxUsers,
			maxContacts: p.maxContacts,
		}));
	} catch {
		return FALLBACK_PLANS;
	}
}
