import { eq } from "drizzle-orm";
import { getSystemConfig } from "~/server/config/runtime-config";
import type { Database } from "~/server/db";
import {
	companies,
	contacts,
	crmTasks,
	invoices,
	subscriptionPlans,
	subscriptions,
} from "~/server/db/schema";

export interface StarterWorkspaceOptions {
	vertical?: string;
	feature?: string;
	userEmail?: string;
	userName?: string;
}

/**
 * Seeds a newly provisioned tenant organization with:
 * 1. An active default Free/Trial subscription
 * 2. 1 sample company tailored to their industry vertical
 * 3. 1 primary contact linked to the company
 * 4. 1 starter draft invoice
 * 5. 1 onboarding CRM task
 */
export async function seedStarterWorkspaceData(
	db: Database,
	organizationId: string,
	options: StarterWorkspaceOptions = {},
) {
	const vertical = options.vertical || "tech-agencies";

	// 1. Ensure a default Free/Trial subscription plan exists
	let freePlan = await db.query.subscriptionPlans.findFirst({
		where: eq(subscriptionPlans.code, "FREE"),
	});

	if (!freePlan) {
		const [createdPlan] = await db
			.insert(subscriptionPlans)
			.values({
				name: "Free Starter Tier",
				code: "FREE",
				description:
					"Standard self-serve starter plan with essential CRM & invoicing access.",
				priceMonthly: 0,
				priceYearly: 0,
				maxUsers: 3,
				maxContacts: 100,
				isActive: true,
			})
			.returning();
		freePlan = createdPlan;
	}

	if (freePlan) {
		const existingSub = await db.query.subscriptions.findFirst({
			where: eq(subscriptions.organizationId, organizationId),
		});

		if (!existingSub) {
			const trialDays = await getSystemConfig<number>(
				db,
				"default_trial_days",
				3,
			);
			const periodEnd = new Date(
				Date.now() + Math.max(1, Number(trialDays) || 3) * 86_400_000,
			);

			await db.insert(subscriptions).values({
				organizationId,
				planId: freePlan.id,
				status: "TRIALING",
				currentPeriodStart: new Date(),
				currentPeriodEnd: periodEnd,
				cancelAtPeriodEnd: false,
			});
		}
	}

	// 2. Create sample company tailored to the vertical
	const companyName =
		vertical === "consultancies"
			? "Apex Global Advisors"
			: vertical === "saas-startups"
				? "CloudMatrix Systems"
				: vertical === "freelance-studios"
					? "Studio Chroma Media"
					: "Apex Digital Solutions";

	const [company] = await db
		.insert(companies)
		.values({
			organizationId,
			name: companyName,
			domain: "apexdesign.example.com",
			industry: vertical.replace(/-/g, " "),
			phone: "+1 555-0199",
		})
		.returning();

	if (!company) return;

	// 3. Create primary contact
	const [contact] = await db
		.insert(contacts)
		.values({
			organizationId,
			companyId: company.id,
			firstName: "Sarah",
			lastName: "Jenkins",
			email: "sarah@apexdesign.example.com",
			phone: "+1 555-0199",
		})
		.returning();

	// 4. Create starter draft invoice
	const invoiceTitle =
		vertical === "consultancies"
			? "Strategic Retainer & Advisory"
			: vertical === "saas-startups"
				? "Enterprise License & Implementation"
				: vertical === "freelance-studios"
					? "Brand Identity & Web Assets"
					: "Web Application Development Sprint";

	const dueDate = new Date();
	dueDate.setDate(dueDate.getDate() + 14);

	await db.insert(invoices).values({
		organizationId,
		companyId: company.id,
		invoiceNumber: "INV-SAMPLE-001",
		title: invoiceTitle,
		status: "DRAFT",
		subtotal: 150000,
		taxAmount: 27000,
		totalAmount: 177000,
		amountPaid: 0,
		balanceDue: 177000,
		dueDate,
		contactEmail: contact?.email || "sarah@apexdesign.example.com",
		contactPhone: contact?.phone || "+1 555-0199",
	});

	// 5. Create starter CRM task
	const taskDueDate = new Date();
	taskDueDate.setDate(taskDueDate.getDate() + 3);

	await db.insert(crmTasks).values({
		organizationId,
		title: `Schedule discovery call with ${companyName}`,
		description:
			"Review project scope and confirm deliverables inside your new DevCRM workspace.",
		priority: "HIGH",
		status: "PENDING",
		dueDate: taskDueDate,
	});
}
