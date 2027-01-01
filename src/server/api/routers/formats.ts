import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
	DEFAULT_FORMAT_BLOCKS,
	DEFAULT_HTML_TEMPLATE,
	FORMAT_TEMPLATE_PRESETS,
	type TemplateLockConfig,
} from "~/lib/document-formats";
import { createTRPCRouter, tenantProcedure } from "~/server/api/trpc";
import { getSystemConfig } from "~/server/config/runtime-config";
import {
	documentFormats,
	organizations,
	subscriptionPlans,
	subscriptions,
} from "~/server/db/schema";

const TEMPLATE_LOCKS_KEY = "billing.template_locks";

const blockSchema = z.object({
	id: z.string(),
	kind: z
		.enum([
			"header",
			"doc_meta",
			"party_details",
			"line_items",
			"totals",
			"amount_in_words",
			"notes_terms",
			"signature",
			"footer",
			"custom_text",
			"custom_badge",
			"divider",
			"spacer",
			"custom_image",
		])
		.optional(),
	label: z.string(),
	enabled: z.boolean(),
	customText: z.string().optional(),
	subText: z.string().optional(),
	fontSize: z.number().min(8).max(72).optional(),
	fontWeight: z.enum(["normal", "medium", "semibold", "bold"]).optional(),
	textAlign: z.enum(["left", "center", "right"]).optional(),
	textColor: z.string().optional(),
	bgColor: z.string().optional(),
	borderColor: z.string().optional(),
	borderWidth: z.number().min(0).max(12).optional(),
	borderRadius: z.number().min(0).max(48).optional(),
	padding: z.number().min(0).max(64).optional(),
	widthPercent: z.number().min(10).max(100).optional(),
	freeform: z.boolean().optional(),
	xPercent: z.number().min(0).max(95).optional(),
	yPercent: z.number().min(0).max(95).optional(),
	imageUrl: z.string().optional(),
	heightPx: z.number().min(1).max(400).optional(),
});

const fieldMappingSchema = z.object({
	id: z.string(),
	fieldKey: z.string(),
	label: z.string(),
	xPercent: z.number().min(0).max(100),
	yPercent: z.number().min(0).max(100),
	fontSize: z.number().min(8).max(36).default(12),
});

async function getResolvedTemplateLocks(db: any) {
	const saved = await getSystemConfig<Record<string, TemplateLockConfig>>(
		db,
		TEMPLATE_LOCKS_KEY,
		{},
	).catch(() => ({}) as Record<string, TemplateLockConfig>);

	const merged: Record<string, TemplateLockConfig> = {};
	for (const preset of FORMAT_TEMPLATE_PRESETS) {
		const ov = saved[preset.key];
		merged[preset.key] = {
			locked: ov?.locked ?? preset.defaultLocked,
			minPlanCode: ov?.minPlanCode ?? (preset.defaultLocked ? "pro" : "free"),
			allowEditing: ov?.allowEditing ?? preset.defaultAllowEditing,
		};
	}
	return merged;
}

async function isTenantOnPaidPlan(db: any, organizationId: string) {
	const [sub, org] = await Promise.all([
		db.query.subscriptions?.findFirst?.({
			where: eq(subscriptions.organizationId, organizationId),
		}) ?? Promise.resolve(undefined),
		db.query.organizations?.findFirst?.({
			where: eq(organizations.id, organizationId),
		}) ?? Promise.resolve(undefined),
	]);
	const planId = sub?.planId || org?.planId;
	if (!planId) return false;
	const plan = await db.query.subscriptionPlans?.findFirst?.({
		where: eq(subscriptionPlans.id, planId),
	});
	if (!plan) return false;
	return (plan.priceMonthly ?? 0) > 0 || (plan.priceYearly ?? 0) > 0;
}

export const formatsRouter = createTRPCRouter({
	getStoreCatalog: tenantProcedure.query(async ({ ctx }) => {
		const isSuperAdmin = ctx.session.user.systemRole === "SUPER_ADMIN";
		const [org, locks, hasPaidPlan] = await Promise.all([
			ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, ctx.tenant.id),
			}),
			getResolvedTemplateLocks(ctx.db),
			isSuperAdmin
				? Promise.resolve(true)
				: isTenantOnPaidPlan(ctx.db, ctx.tenant.id),
		]);

		const addressParts = [
			org?.addressStreet,
			org?.addressCity,
			org?.addressState,
			org?.addressCountry,
		].filter(Boolean);

		return {
			tenantBranding: {
				orgName: org?.displayName || org?.name || "Your Company",
				logoUrl: org?.logoUrl || "",
				gstin: org?.gstin || "",
				address: addressParts.join(", "),
				phone: org?.phone || "",
				currency: org?.baseCurrency || "INR",
			},
			hasPaidPlan,
			templates: FORMAT_TEMPLATE_PRESETS.map((preset) => {
				const lock = locks[preset.key] ?? {
					locked: preset.defaultLocked,
					minPlanCode: preset.defaultLocked ? "pro" : "free",
					allowEditing: preset.defaultAllowEditing,
				};
				return {
					...preset,
					isPlanGated: lock.locked,
					isLockedForTenant: !isSuperAdmin && lock.locked && !hasPaidPlan,
					minPlanCode: lock.minPlanCode || "pro",
					allowEditing: isSuperAdmin ? true : lock.allowEditing,
				};
			}),
		};
	}),

	selectStoreTemplate: tenantProcedure
		.input(
			z.object({
				templateKey: z.string(),
				documentType: z.enum(["QUOTE", "INVOICE"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const preset = FORMAT_TEMPLATE_PRESETS.find(
				(p) => p.key === input.templateKey,
			);
			if (!preset) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Template not found in store",
				});
			}

			const isSuperAdmin = ctx.session.user.systemRole === "SUPER_ADMIN";
			const [locks, hasPaidPlan, org] = await Promise.all([
				getResolvedTemplateLocks(ctx.db),
				isSuperAdmin
					? Promise.resolve(true)
					: isTenantOnPaidPlan(ctx.db, ctx.tenant.id),
				ctx.db.query.organizations.findFirst({
					where: eq(organizations.id, ctx.tenant.id),
				}),
			]);

			const lock = locks[preset.key];
			if (!isSuperAdmin && lock?.locked && !hasPaidPlan) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"This premium template requires an upgraded plan. Please upgrade to unlock.",
				});
			}

			return ctx.db.transaction(async (tx) => {
				await tx
					.update(documentFormats)
					.set({ isDefault: false })
					.where(
						and(
							eq(documentFormats.organizationId, ctx.tenant.id),
							eq(documentFormats.documentType, input.documentType),
						),
					);

				const [created] = await tx
					.insert(documentFormats)
					.values({
						organizationId: ctx.tenant.id,
						name: `${preset.name} (${input.documentType === "QUOTE" ? "Quote" : "Invoice"})`,
						documentType: input.documentType,
						builderMode: "TEMPLATE",
						templateKey: preset.key,
						isDefault: true,
						headerImageUrl: org?.logoUrl || null,
						htmlContent: DEFAULT_HTML_TEMPLATE,
						blocksConfig: DEFAULT_FORMAT_BLOCKS,
						styleConfig: {
							accentColor: preset.accentColor,
							fontFamily: "Inter",
							showBorder: true,
						},
					})
					.returning();

				return created;
			});
		}),

	list: tenantProcedure
		.input(
			z
				.object({
					documentType: z.enum(["QUOTE", "INVOICE"]).optional(),
				})
				.optional(),
		)
		.query(async ({ ctx, input }) => {
			return ctx.db
				.select()
				.from(documentFormats)
				.where(
					input?.documentType
						? and(
								eq(documentFormats.organizationId, ctx.tenant.id),
								eq(documentFormats.documentType, input.documentType),
							)
						: eq(documentFormats.organizationId, ctx.tenant.id),
				)
				.orderBy(
					desc(documentFormats.isDefault),
					desc(documentFormats.createdAt),
				);
		}),

	getDefault: tenantProcedure
		.input(z.object({ documentType: z.enum(["QUOTE", "INVOICE"]) }))
		.query(async ({ ctx, input }) => {
			const row = await ctx.db.query.documentFormats.findFirst({
				where: and(
					eq(documentFormats.organizationId, ctx.tenant.id),
					eq(documentFormats.documentType, input.documentType),
					eq(documentFormats.isDefault, true),
				),
			});
			return row ?? null;
		}),

	upsert: tenantProcedure
		.input(
			z.object({
				id: z.string().optional(),
				name: z.string().min(1),
				documentType: z.enum(["QUOTE", "INVOICE"]),
				builderMode: z.enum([
					"TEMPLATE",
					"DRAG_DROP",
					"HEADER_FOOTER",
					"HTML",
					"MAPPED_PAGE",
				]),
				templateKey: z.string().optional(),
				isDefault: z.boolean().default(false),
				htmlContent: z.string().optional(),
				headerImageUrl: z.string().optional(),
				footerImageUrl: z.string().optional(),
				backgroundImageUrl: z.string().optional(),
				blocksConfig: z.array(blockSchema).optional(),
				fieldMappings: z.array(fieldMappingSchema).optional(),
				styleConfig: z
					.object({
						accentColor: z.string().default("#0A84FF"),
						fontFamily: z.string().default("Inter"),
						showBorder: z.boolean().default(true),
					})
					.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const isSuperAdmin = ctx.session.user.systemRole === "SUPER_ADMIN";
			if (!isSuperAdmin && input.templateKey) {
				const locks = await getResolvedTemplateLocks(ctx.db);
				const lock = locks[input.templateKey];
				if (lock && !lock.allowEditing && input.id) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message:
							"Editing this template is locked by the platform administrator.",
					});
				}
			}

			return ctx.db.transaction(async (tx) => {
				if (input.isDefault) {
					await tx
						.update(documentFormats)
						.set({ isDefault: false })
						.where(
							and(
								eq(documentFormats.organizationId, ctx.tenant.id),
								eq(documentFormats.documentType, input.documentType),
							),
						);
				}

				if (input.id) {
					const [updated] = await tx
						.update(documentFormats)
						.set({
							name: input.name,
							documentType: input.documentType,
							builderMode: input.builderMode,
							templateKey: input.templateKey ?? null,
							isDefault: input.isDefault,
							htmlContent: input.htmlContent ?? null,
							headerImageUrl: input.headerImageUrl ?? null,
							footerImageUrl: input.footerImageUrl ?? null,
							backgroundImageUrl: input.backgroundImageUrl ?? null,
							blocksConfig: input.blocksConfig ?? null,
							fieldMappings: input.fieldMappings ?? null,
							styleConfig: input.styleConfig ?? null,
						})
						.where(
							and(
								eq(documentFormats.id, input.id),
								eq(documentFormats.organizationId, ctx.tenant.id),
							),
						)
						.returning();
					if (!updated) {
						throw new TRPCError({
							code: "NOT_FOUND",
							message: "Format not found",
						});
					}
					return updated;
				}

				const [created] = await tx
					.insert(documentFormats)
					.values({
						organizationId: ctx.tenant.id,
						name: input.name,
						documentType: input.documentType,
						builderMode: input.builderMode,
						templateKey: input.templateKey ?? "classic_indigo",
						isDefault: input.isDefault,
						htmlContent: input.htmlContent ?? null,
						headerImageUrl: input.headerImageUrl ?? null,
						footerImageUrl: input.footerImageUrl ?? null,
						backgroundImageUrl: input.backgroundImageUrl ?? null,
						blocksConfig: input.blocksConfig ?? null,
						fieldMappings: input.fieldMappings ?? null,
						styleConfig: input.styleConfig ?? null,
					})
					.returning();
				return created;
			});
		}),

	setDefault: tenantProcedure
		.input(
			z.object({
				id: z.string(),
				documentType: z.enum(["QUOTE", "INVOICE"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await ctx.db.transaction(async (tx) => {
				await tx
					.update(documentFormats)
					.set({ isDefault: false })
					.where(
						and(
							eq(documentFormats.organizationId, ctx.tenant.id),
							eq(documentFormats.documentType, input.documentType),
						),
					);
				await tx
					.update(documentFormats)
					.set({ isDefault: true })
					.where(
						and(
							eq(documentFormats.id, input.id),
							eq(documentFormats.organizationId, ctx.tenant.id),
						),
					);
			});
			return { success: true };
		}),

	delete: tenantProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(documentFormats)
				.where(
					and(
						eq(documentFormats.id, input.id),
						eq(documentFormats.organizationId, ctx.tenant.id),
					),
				);
			return { deleted: true };
		}),
});
