import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, tenantProcedure } from "~/server/api/trpc";
import { documentFormats } from "~/server/db/schema";

const blockSchema = z.object({
	id: z.string(),
	label: z.string(),
	enabled: z.boolean(),
});

const fieldMappingSchema = z.object({
	id: z.string(),
	fieldKey: z.string(),
	label: z.string(),
	xPercent: z.number().min(0).max(100),
	yPercent: z.number().min(0).max(100),
	fontSize: z.number().min(8).max(36).default(12),
});

export const formatsRouter = createTRPCRouter({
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
