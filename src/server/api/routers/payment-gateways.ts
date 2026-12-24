import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, entitlementProcedure } from "~/server/api/trpc";
import { tenantPaymentGateways } from "~/server/db/schema";
import { encryptSecret, maskSecret } from "~/server/security/encryption";

const providerSchema = z.enum(["RAZORPAY", "STRIPE"]);

const paymentAdminProcedure = entitlementProcedure(
	"online_invoice_payments",
).use(({ ctx, next }) => {
	if (ctx.session.user.systemRole !== "SUPER_ADMIN") {
		const role = ctx.tenant.role.toUpperCase();
		if (!["OWNER", "ADMIN", "TENANT_OWNER"].includes(role)) {
			throw new TRPCError({
				code: "FORBIDDEN",
				message: "Only Tenant Owners or Admins can manage payment gateways.",
			});
		}
	}
	return next();
});

export const paymentGatewaysRouter = createTRPCRouter({
	list: paymentAdminProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db.query.tenantPaymentGateways.findMany({
			where: eq(tenantPaymentGateways.organizationId, ctx.tenant.id),
		});

		return {
			organizationId: ctx.tenant.id,
			gateways: rows.map((row) => ({
				id: row.id,
				organizationId: row.organizationId,
				provider: row.provider,
				publicKey: row.publicKey,
				secretKeyMasked: maskSecret(row.encryptedSecretKey),
				webhookSecretMasked: maskSecret(row.encryptedWebhookSecret),
				isActive: row.isActive,
				isTestMode: row.isTestMode,
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			})),
		};
	}),

	upsert: paymentAdminProcedure
		.input(
			z.object({
				provider: providerSchema,
				publicKey: z
					.string()
					.trim()
					.min(4, "Public/Publishable key is required"),
				secretKey: z.string().trim().optional(),
				webhookSecret: z.string().trim().optional(),
				isActive: z.boolean().default(true),
				isTestMode: z.boolean().default(true),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const existing = await ctx.db.query.tenantPaymentGateways.findFirst({
				where: and(
					eq(tenantPaymentGateways.organizationId, ctx.tenant.id),
					eq(tenantPaymentGateways.provider, input.provider),
				),
			});

			if (!existing) {
				if (!input.secretKey || !input.webhookSecret) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message:
							"Secret key and webhook secret are required when configuring a new gateway.",
					});
				}
				const [created] = await ctx.db
					.insert(tenantPaymentGateways)
					.values({
						organizationId: ctx.tenant.id,
						provider: input.provider,
						publicKey: input.publicKey,
						encryptedSecretKey: encryptSecret(input.secretKey),
						encryptedWebhookSecret: encryptSecret(input.webhookSecret),
						isActive: input.isActive,
						isTestMode: input.isTestMode,
					})
					.returning();

				return {
					id: created!.id,
					provider: created!.provider,
					publicKey: created!.publicKey,
					secretKeyMasked: maskSecret(created!.encryptedSecretKey),
					webhookSecretMasked: maskSecret(created!.encryptedWebhookSecret),
					isActive: created!.isActive,
					isTestMode: created!.isTestMode,
				};
			}

			const [updated] = await ctx.db
				.update(tenantPaymentGateways)
				.set({
					publicKey: input.publicKey,
					encryptedSecretKey: input.secretKey
						? encryptSecret(input.secretKey)
						: existing.encryptedSecretKey,
					encryptedWebhookSecret: input.webhookSecret
						? encryptSecret(input.webhookSecret)
						: existing.encryptedWebhookSecret,
					isActive: input.isActive,
					isTestMode: input.isTestMode,
				})
				.where(eq(tenantPaymentGateways.id, existing.id))
				.returning();

			return {
				id: updated!.id,
				provider: updated!.provider,
				publicKey: updated!.publicKey,
				secretKeyMasked: maskSecret(updated!.encryptedSecretKey),
				webhookSecretMasked: maskSecret(updated!.encryptedWebhookSecret),
				isActive: updated!.isActive,
				isTestMode: updated!.isTestMode,
			};
		}),

	toggleActive: paymentAdminProcedure
		.input(
			z.object({
				provider: providerSchema,
				isActive: z.boolean(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [updated] = await ctx.db
				.update(tenantPaymentGateways)
				.set({ isActive: input.isActive })
				.where(
					and(
						eq(tenantPaymentGateways.organizationId, ctx.tenant.id),
						eq(tenantPaymentGateways.provider, input.provider),
					),
				)
				.returning();

			if (!updated) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: `${input.provider} gateway is not configured yet.`,
				});
			}

			return {
				provider: updated.provider,
				isActive: updated.isActive,
			};
		}),

	toggleTestMode: paymentAdminProcedure
		.input(
			z.object({
				provider: providerSchema,
				isTestMode: z.boolean(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [updated] = await ctx.db
				.update(tenantPaymentGateways)
				.set({ isTestMode: input.isTestMode })
				.where(
					and(
						eq(tenantPaymentGateways.organizationId, ctx.tenant.id),
						eq(tenantPaymentGateways.provider, input.provider),
					),
				)
				.returning();

			if (!updated) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: `${input.provider} gateway is not configured yet.`,
				});
			}

			return {
				provider: updated.provider,
				isTestMode: updated.isTestMode,
			};
		}),

	remove: paymentAdminProcedure
		.input(z.object({ provider: providerSchema }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(tenantPaymentGateways)
				.where(
					and(
						eq(tenantPaymentGateways.organizationId, ctx.tenant.id),
						eq(tenantPaymentGateways.provider, input.provider),
					),
				);
			return { success: true };
		}),
});
