import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getTenantEntitlements } from "~/server/api/services/entitlements";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import {
	companies,
	contacts,
	deals,
	invoices,
	organizationMembers,
	organizations,
	products,
	userSettings,
	users,
	verificationTokens,
} from "~/server/db/schema";
import { sendTransactionalEmail } from "~/server/notifications/mailer";

function isOrgAdminRole(role?: string | null): boolean {
	return (
		role === "OWNER" ||
		role === "ADMIN" ||
		role === "TENANT_OWNER" ||
		role === "TENANT_ADMIN"
	);
}

export const settingsRouter = createTRPCRouter({
	getProfile: protectedProcedure.query(async ({ ctx }) => {
		const user = await ctx.db.query.users.findFirst({
			where: eq(users.id, ctx.session.user.id),
		});

		if (!user) {
			throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
		}

		const orgId = ctx.session.user.organizationId;
		let settings = null;
		if (orgId) {
			settings = await ctx.db.query.userSettings.findFirst({
				where: and(
					eq(userSettings.organizationId, orgId),
					eq(userSettings.userId, ctx.session.user.id),
				),
			});
		}

		return {
			user: {
				name: user.name,
				email: user.email,
				phone: user.phone,
				image: user.image,
			},
			settings: settings
				? {
						theme: settings.theme,
						locale: settings.locale,
					}
				: null,
		};
	}),

	updateProfile: protectedProcedure
		.input(
			z.object({
				name: z.string().min(2),
				phone: z.string().optional(),
				image: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.update(users)
				.set({
					name: input.name,
					phone: input.phone,
					image: input.image,
				})
				.where(eq(users.id, ctx.session.user.id));
			return { success: true };
		}),

	updatePreferences: protectedProcedure
		.input(
			z.object({
				theme: z.string(),
				locale: z.string(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const orgId = ctx.session.user.organizationId;
			if (!orgId) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Organization missing",
				});
			}

			const settings = await ctx.db.query.userSettings.findFirst({
				where: and(
					eq(userSettings.organizationId, orgId),
					eq(userSettings.userId, ctx.session.user.id),
				),
			});

			if (settings) {
				await ctx.db
					.update(userSettings)
					.set({ theme: input.theme, locale: input.locale })
					.where(eq(userSettings.id, settings.id));
			} else {
				await ctx.db.insert(userSettings).values({
					organizationId: orgId,
					userId: ctx.session.user.id,
					theme: input.theme,
					locale: input.locale,
				});
			}

			return { success: true };
		}),

	changePassword: protectedProcedure
		.input(
			z.object({
				currentPassword: z.string().min(1),
				newPassword: z.string().min(6),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const user = await ctx.db.query.users.findFirst({
				where: eq(users.id, ctx.session.user.id),
			});
			if (!user || !user.passwordHash) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User not found or credentials not initialized",
				});
			}

			const isCurrentValid = await bcrypt.compare(
				input.currentPassword,
				user.passwordHash,
			);
			if (!isCurrentValid) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Current password does not match",
				});
			}

			const passwordHash = await bcrypt.hash(input.newPassword, 10);

			await ctx.db
				.update(users)
				.set({ passwordHash })
				.where(eq(users.id, ctx.session.user.id));

			return { success: true };
		}),

	requestPasswordReset: protectedProcedure.mutation(async ({ ctx }) => {
		const user = await ctx.db.query.users.findFirst({
			where: eq(users.id, ctx.session.user.id),
		});
		if (!user?.email) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "No email address associated with this account.",
			});
		}

		const code = String(crypto.randomInt(100000, 999999));
		const identifier = `pw-reset:${user.id}`;
		const expires = new Date(Date.now() + 15 * 60 * 1000);

		await ctx.db
			.delete(verificationTokens)
			.where(eq(verificationTokens.identifier, identifier));

		await ctx.db.insert(verificationTokens).values({
			identifier,
			token: code,
			expires,
		});

		await sendTransactionalEmail(ctx.db, {
			organizationId: ctx.session.user.organizationId || "platform",
			to: user.email,
			subject: "Your DevCRM Password Reset Code",
			body: `Hello ${user.name ?? "there"},\n\nUse this 6-digit verification code to reset your password in Settings -> Security:\n\n${code}\n\nThis code expires in 15 minutes.`,
		}).catch(() => null);

		return {
			sent: true,
			email: user.email,
		};
	}),

	confirmPasswordReset: protectedProcedure
		.input(
			z.object({
				code: z.string().trim().min(6).max(6),
				newPassword: z.string().min(6),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const identifier = `pw-reset:${ctx.session.user.id}`;
			const record = await ctx.db.query.verificationTokens.findFirst({
				where: and(
					eq(verificationTokens.identifier, identifier),
					eq(verificationTokens.token, input.code),
				),
			});

			if (!record || record.expires < new Date()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Invalid or expired verification code.",
				});
			}

			const passwordHash = await bcrypt.hash(input.newPassword, 10);
			await ctx.db
				.update(users)
				.set({ passwordHash })
				.where(eq(users.id, ctx.session.user.id));

			await ctx.db
				.delete(verificationTokens)
				.where(eq(verificationTokens.identifier, identifier));

			return { success: true };
		}),

	getOrganizationSettings: protectedProcedure.query(async ({ ctx }) => {
		const orgId =
			ctx.impersonatedOrgId || ctx.session.user.organizationId || null;
		if (!orgId) {
			if (ctx.session.user.systemRole === "SUPER_ADMIN") {
				return {
					organization: null,
					customLabels: null,
				};
			}
			throw new TRPCError({ code: "BAD_REQUEST", message: "No organization" });
		}

		// Check RBAC
		const isSuperAdmin = ctx.session.user.systemRole === "SUPER_ADMIN";
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: and(
				eq(organizationMembers.organizationId, orgId),
				eq(organizationMembers.userId, ctx.session.user.id),
			),
		});

		if (!isSuperAdmin && (!member || !isOrgAdminRole(member.role))) {
			throw new TRPCError({ code: "FORBIDDEN", message: "Not authorized" });
		}

		const org = await ctx.db.query.organizations.findFirst({
			where: eq(organizations.id, orgId),
		});

		const settings = await ctx.db.query.userSettings.findFirst({
			where: and(
				eq(userSettings.organizationId, orgId),
				eq(userSettings.userId, ctx.session.user.id),
			),
		});

		return {
			organization: org,
			customLabels: settings?.customLabels,
		};
	}),

	updateOrganization: protectedProcedure
		.input(
			z.object({
				name: z.string().min(2),
				logoUrl: z.string().optional(),
				industry: z.string().optional(),
				currency: z.string().optional(),
				baseCurrency: z.string().trim().length(3).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const orgId = ctx.impersonatedOrgId || ctx.session.user.organizationId;
			if (!orgId)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "No organization",
				});

			const isSuperAdmin = ctx.session.user.systemRole === "SUPER_ADMIN";
			const member = await ctx.db.query.organizationMembers.findFirst({
				where: and(
					eq(organizationMembers.organizationId, orgId),
					eq(organizationMembers.userId, ctx.session.user.id),
				),
			});

			if (!isSuperAdmin && (!member || !isOrgAdminRole(member.role))) {
				throw new TRPCError({ code: "FORBIDDEN", message: "Not authorized" });
			}

			const currentOrg = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, orgId),
			});

			if (
				input.logoUrl &&
				input.logoUrl.trim() !== "" &&
				input.logoUrl !== currentOrg?.logoUrl &&
				ctx.session.user.systemRole !== "SUPER_ADMIN"
			) {
				const entitlements = await getTenantEntitlements(ctx.db, orgId);
				if (!entitlements.features.hasCustomDomains) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message:
							"Custom Brand Mark & Custom Domains are not included in your current plan. Please upgrade to customize branding.",
					});
				}
			}

			const resolvedCurrency = (
				input.baseCurrency ||
				input.currency ||
				"INR"
			).toUpperCase();

			await ctx.db
				.update(organizations)
				.set({
					name: input.name,
					logoUrl: input.logoUrl,
					currency: resolvedCurrency,
					baseCurrency: resolvedCurrency,
				})
				.where(eq(organizations.id, orgId));

			return { success: true };
		}),

	updateBrandingPatterns: protectedProcedure
		.input(
			z.object({
				quotePattern: z.string(),
				invoicePattern: z.string(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const orgId = ctx.impersonatedOrgId || ctx.session.user.organizationId;
			if (!orgId)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "No organization",
				});

			const isSuperAdmin = ctx.session.user.systemRole === "SUPER_ADMIN";
			const member = await ctx.db.query.organizationMembers.findFirst({
				where: and(
					eq(organizationMembers.organizationId, orgId),
					eq(organizationMembers.userId, ctx.session.user.id),
				),
			});

			if (!isSuperAdmin && (!member || !isOrgAdminRole(member.role))) {
				throw new TRPCError({ code: "FORBIDDEN", message: "Not authorized" });
			}

			const settings = await ctx.db.query.userSettings.findFirst({
				where: and(
					eq(userSettings.organizationId, orgId),
					eq(userSettings.userId, ctx.session.user.id),
				),
			});

			const updatedLabels = {
				...(settings?.customLabels ? (settings.customLabels as any) : {}),
				quotePattern: input.quotePattern,
				invoicePattern: input.invoicePattern,
			};

			if (settings) {
				await ctx.db
					.update(userSettings)
					.set({ customLabels: updatedLabels })
					.where(eq(userSettings.id, settings.id));
			} else {
				await ctx.db.insert(userSettings).values({
					organizationId: orgId,
					userId: ctx.session.user.id,
					customLabels: updatedLabels,
				});
			}

			return { success: true };
		}),
	getMembers: protectedProcedure.query(async ({ ctx }) => {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});
		const orgId = ctx.session.user.organizationId || member?.organizationId;
		if (!orgId) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "No organization found",
			});
		}

		const members = await ctx.db
			.select({
				id: organizationMembers.id,
				userId: organizationMembers.userId,
				role: organizationMembers.role,
				createdAt: organizationMembers.createdAt,
				userName: users.name,
				userEmail: users.email,
				userImage: users.image,
			})
			.from(organizationMembers)
			.innerJoin(users, eq(organizationMembers.userId, users.id))
			.where(eq(organizationMembers.organizationId, orgId));

		return members;
	}),

	inviteMember: protectedProcedure
		.input(
			z.object({
				email: z.string().email(),
				role: z.enum(["OWNER", "ADMIN", "MEMBER", "VIEWER"]).default("MEMBER"),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const member = await ctx.db.query.organizationMembers.findFirst({
				where: eq(organizationMembers.userId, ctx.session.user.id),
			});
			const orgId = ctx.session.user.organizationId || member?.organizationId;
			if (!orgId)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "No organization",
				});

			if (!member || (member.role !== "OWNER" && member.role !== "ADMIN")) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only Owners and Admins can invite members",
				});
			}

			// Check if user already exists
			let targetUser = await ctx.db.query.users.findFirst({
				where: eq(users.email, input.email),
			});

			if (!targetUser) {
				const [newUser] = await ctx.db
					.insert(users)
					.values({
						email: input.email,
						name: input.email.split("@")[0] || "Invited User",
						systemRole: "USER",
					})
					.returning();
				targetUser = newUser;
			}

			if (!targetUser) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Failed to create user",
				});
			}

			// Check if already member
			const existingMember = await ctx.db.query.organizationMembers.findFirst({
				where: and(
					eq(organizationMembers.organizationId, orgId),
					eq(organizationMembers.userId, targetUser.id),
				),
			});

			if (existingMember) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "User is already a member of this workspace",
				});
			}

			// Enforce seat bifurcation quotas (Admin seats vs Employee/Member seats)
			const [entitlements, currentMembers] = await Promise.all([
				getTenantEntitlements(ctx.db, orgId),
				ctx.db.query.organizationMembers.findMany({
					where: eq(organizationMembers.organizationId, orgId),
				}),
			]);
			const maxTotal = entitlements.quotas.maxUsers;
			const maxAdmins = entitlements.quotas.maxAdminSeats;
			const maxEmployees = entitlements.quotas.maxMemberSeats;
			const currentAdmins = currentMembers.filter(
				(m) => m.role === "OWNER" || m.role === "ADMIN",
			).length;
			const currentEmployees = currentMembers.filter(
				(m) => m.role !== "OWNER" && m.role !== "ADMIN",
			).length;

			if (maxTotal >= 0 && currentMembers.length >= maxTotal) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: `Team seat limit reached (${currentMembers.length}/${maxTotal}). Upgrade your plan to add more members.`,
				});
			}
			const isInvitingAdmin = input.role === "OWNER" || input.role === "ADMIN";
			if (isInvitingAdmin && maxAdmins >= 0 && currentAdmins >= maxAdmins) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: `Admin seat limit reached (${currentAdmins}/${maxAdmins}). Upgrade your plan or invite as Employee.`,
				});
			}
			if (
				!isInvitingAdmin &&
				maxEmployees >= 0 &&
				currentEmployees >= maxEmployees
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: `Employee seat limit reached (${currentEmployees}/${maxEmployees}). Upgrade your plan to add more employees.`,
				});
			}

			const [newMember] = await ctx.db
				.insert(organizationMembers)
				.values({
					organizationId: orgId,
					userId: targetUser.id,
					role: input.role,
				})
				.returning();

			return newMember;
		}),

	updateMemberRole: protectedProcedure
		.input(
			z.object({
				memberId: z.string(),
				role: z.enum(["OWNER", "ADMIN", "MEMBER", "VIEWER"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const callerMember = await ctx.db.query.organizationMembers.findFirst({
				where: eq(organizationMembers.userId, ctx.session.user.id),
			});
			const orgId =
				ctx.session.user.organizationId || callerMember?.organizationId;
			if (!orgId)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "No organization",
				});

			if (
				!callerMember ||
				(callerMember.role !== "OWNER" && callerMember.role !== "ADMIN")
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only Owners and Admins can update roles",
				});
			}

			const targetMember = await ctx.db.query.organizationMembers.findFirst({
				where: and(
					eq(organizationMembers.id, input.memberId),
					eq(organizationMembers.organizationId, orgId),
				),
			});

			if (!targetMember) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Member not found in this organization",
				});
			}

			if (targetMember.role === "OWNER" && input.role !== "OWNER") {
				const owners = await ctx.db.query.organizationMembers.findMany({
					where: and(
						eq(organizationMembers.organizationId, orgId),
						eq(organizationMembers.role, "OWNER"),
					),
				});
				if (owners.length <= 1) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Organization must have at least one OWNER",
					});
				}
			}

			const wasAdmin =
				targetMember.role === "OWNER" || targetMember.role === "ADMIN";
			const willBeAdmin = input.role === "OWNER" || input.role === "ADMIN";
			if (wasAdmin !== willBeAdmin) {
				const [entitlements, currentMembers] = await Promise.all([
					getTenantEntitlements(ctx.db, orgId),
					ctx.db.query.organizationMembers.findMany({
						where: eq(organizationMembers.organizationId, orgId),
					}),
				]);
				const currentAdmins = currentMembers.filter(
					(m) => m.role === "OWNER" || m.role === "ADMIN",
				).length;
				const currentEmployees = currentMembers.filter(
					(m) => m.role !== "OWNER" && m.role !== "ADMIN",
				).length;
				if (
					willBeAdmin &&
					entitlements.quotas.maxAdminSeats >= 0 &&
					currentAdmins >= entitlements.quotas.maxAdminSeats
				) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: `Admin seat limit reached (${currentAdmins}/${entitlements.quotas.maxAdminSeats}). Upgrade your plan to promote more admins.`,
					});
				}
				if (
					!willBeAdmin &&
					entitlements.quotas.maxMemberSeats >= 0 &&
					currentEmployees >= entitlements.quotas.maxMemberSeats
				) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: `Employee seat limit reached (${currentEmployees}/${entitlements.quotas.maxMemberSeats}). Upgrade your plan to add more employees.`,
					});
				}
			}

			await ctx.db
				.update(organizationMembers)
				.set({ role: input.role })
				.where(eq(organizationMembers.id, input.memberId));

			return { success: true };
		}),

	removeMember: protectedProcedure
		.input(z.object({ memberId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const callerMember = await ctx.db.query.organizationMembers.findFirst({
				where: eq(organizationMembers.userId, ctx.session.user.id),
			});
			const orgId =
				ctx.session.user.organizationId || callerMember?.organizationId;
			if (!orgId)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "No organization",
				});

			if (
				!callerMember ||
				(callerMember.role !== "OWNER" && callerMember.role !== "ADMIN")
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only Owners and Admins can remove members",
				});
			}

			const targetMember = await ctx.db.query.organizationMembers.findFirst({
				where: and(
					eq(organizationMembers.id, input.memberId),
					eq(organizationMembers.organizationId, orgId),
				),
			});

			if (!targetMember) {
				throw new TRPCError({ code: "NOT_FOUND", message: "Member not found" });
			}

			if (targetMember.role === "OWNER") {
				const owners = await ctx.db.query.organizationMembers.findMany({
					where: and(
						eq(organizationMembers.organizationId, orgId),
						eq(organizationMembers.role, "OWNER"),
					),
				});
				if (owners.length <= 1) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Cannot remove the only workspace OWNER",
					});
				}
			}

			await ctx.db
				.delete(organizationMembers)
				.where(eq(organizationMembers.id, input.memberId));

			return { success: true };
		}),

	exportTenantData: protectedProcedure.query(async ({ ctx }) => {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: eq(organizationMembers.userId, ctx.session.user.id),
		});
		const orgId = ctx.session.user.organizationId || member?.organizationId;
		if (!orgId) {
			throw new TRPCError({ code: "BAD_REQUEST", message: "No organization" });
		}

		if (ctx.session.user.systemRole !== "SUPER_ADMIN") {
			const orgMember = await ctx.db.query.organizationMembers.findFirst({
				where: and(
					eq(organizationMembers.organizationId, orgId),
					eq(organizationMembers.userId, ctx.session.user.id),
				),
			});
			if (!orgMember || orgMember.role !== "OWNER") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only Workspace Owners can export full tenant data.",
				});
			}

			const entitlements = await getTenantEntitlements(ctx.db, orgId);
			if (!entitlements.features.hasDataExport) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"Data Export & Portability is not included in your current plan. Please upgrade to export workspace data.",
				});
			}
		}

		const [org, orgCompanies, orgContacts, orgDeals, orgProducts, orgInvoices] =
			await Promise.all([
				ctx.db.query.organizations.findFirst({
					where: eq(organizations.id, orgId),
				}),
				ctx.db.query.companies.findMany({
					where: eq(companies.organizationId, orgId),
				}),
				ctx.db.query.contacts.findMany({
					where: eq(contacts.organizationId, orgId),
				}),
				ctx.db.query.deals.findMany({
					where: eq(deals.organizationId, orgId),
				}),
				ctx.db.query.products.findMany({
					where: eq(products.organizationId, orgId),
				}),
				ctx.db.query.invoices.findMany({
					where: eq(invoices.organizationId, orgId),
				}),
			]);

		const toCsv = (rows: Record<string, unknown>[]) => {
			if (rows.length === 0) return "";
			const keys = Object.keys(rows[0]!);
			const esc = (v: unknown) => {
				const s =
					v === null || v === undefined
						? ""
						: typeof v === "object"
							? JSON.stringify(v)
							: String(v);
				return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
			};
			return [
				keys.join(","),
				...rows.map((r) => keys.map((k) => esc(r[k])).join(",")),
			].join("\n");
		};

		return {
			exportedAt: new Date().toISOString(),
			organization: org ? { id: org.id, name: org.name, slug: org.slug } : null,
			counts: {
				companies: orgCompanies.length,
				contacts: orgContacts.length,
				deals: orgDeals.length,
				products: orgProducts.length,
				invoices: orgInvoices.length,
			},
			jsonArchive: JSON.stringify(
				{
					exportedAt: new Date().toISOString(),
					organization: org,
					companies: orgCompanies,
					contacts: orgContacts,
					deals: orgDeals,
					products: orgProducts,
					invoices: orgInvoices,
				},
				null,
				2,
			),
			csvFiles: {
				companies: toCsv(orgCompanies as Record<string, unknown>[]),
				contacts: toCsv(orgContacts as Record<string, unknown>[]),
				deals: toCsv(orgDeals as Record<string, unknown>[]),
				products: toCsv(orgProducts as Record<string, unknown>[]),
				invoices: toCsv(orgInvoices as Record<string, unknown>[]),
			},
		};
	}),
});
