import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock auth before importing tenancy/trpc
vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

import {
	assertTenantAdmin,
	assertTenantOwner,
	assertTenantRole,
	resolveTenantSession,
} from "../tenancy";
import { getCompanyById, getContactById } from "../crm";
import { getDealById } from "../deals";
import { getInvoiceById, getQuoteById } from "../billing";
import { getAutomationRuleById } from "../automations";
import { getTenantMember } from "../members";

describe("Server Data Access Layer (DAL) - Tenant Isolation & RBAC", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe("Tenancy & Role Assertions", () => {
		it("should reject unauthenticated tenant session resolution", async () => {
			await expect(resolveTenantSession({ session: null } as any)).rejects.toThrow(
				"Authentication required to access tenant resources.",
			);
		});

		it("should assert allowed tenant roles correctly", () => {
			const memberContext = {
				organizationId: "org-1",
				role: "MEMBER",
				isOwner: false,
				isAdmin: false,
			};

			expect(() =>
				assertTenantRole(memberContext, ["MEMBER", "ADMIN"]),
			).not.toThrow();

			expect(() =>
				assertTenantRole(memberContext, ["ADMIN", "OWNER"], "edit settings"),
			).toThrow(/Insufficient tenant permissions to edit settings/);
		});

		it("should allow SUPER_ADMIN to bypass role checks", () => {
			const superAdminContext = {
				organizationId: "org-1",
				role: "SUPER_ADMIN",
				isOwner: true,
				isAdmin: true,
			};

			expect(() =>
				assertTenantRole(superAdminContext, ["OWNER"]),
			).not.toThrow();
		});

		it("should enforce admin and owner assertions", () => {
			const adminContext = {
				organizationId: "org-1",
				role: "ADMIN",
				isOwner: false,
				isAdmin: true,
			};

			expect(() => assertTenantAdmin(adminContext)).not.toThrow();
			expect(() => assertTenantOwner(adminContext)).toThrow(
				"Organization Owner privileges required",
			);
		});
	});

	describe("Cross-Tenant Isolation in Domain Queries", () => {
		const mockDb = {
			query: {
				companies: { findFirst: vi.fn() },
				contacts: { findFirst: vi.fn() },
				deals: { findFirst: vi.fn() },
				invoices: { findFirst: vi.fn() },
				quotes: { findFirst: vi.fn() },
				automationRules: { findFirst: vi.fn() },
				organizationMembers: { findFirst: vi.fn() },
			},
		};

		it("should throw NOT_FOUND when company belongs to different organization", async () => {
			mockDb.query.companies.findFirst.mockResolvedValue(null);

			await expect(
				getCompanyById(mockDb, "org-tenant-a", "comp-of-tenant-b"),
			).rejects.toThrow("Company not found in current organization.");
		});

		it("should throw NOT_FOUND when contact belongs to different organization", async () => {
			mockDb.query.contacts.findFirst.mockResolvedValue(null);

			await expect(
				getContactById(mockDb, "org-tenant-a", "contact-of-tenant-b"),
			).rejects.toThrow("Contact not found in current organization.");
		});

		it("should throw NOT_FOUND when deal belongs to different organization", async () => {
			mockDb.query.deals.findFirst.mockResolvedValue(null);

			await expect(
				getDealById(mockDb, "org-tenant-a", "deal-of-tenant-b"),
			).rejects.toThrow("Deal not found in current organization.");
		});

		it("should throw NOT_FOUND when invoice belongs to different organization", async () => {
			mockDb.query.invoices.findFirst.mockResolvedValue(null);

			await expect(
				getInvoiceById(mockDb, "org-tenant-a", "inv-of-tenant-b"),
			).rejects.toThrow("Invoice not found in current organization.");
		});

		it("should throw NOT_FOUND when quote belongs to different organization", async () => {
			mockDb.query.quotes.findFirst.mockResolvedValue(null);

			await expect(
				getQuoteById(mockDb, "org-tenant-a", "quote-of-tenant-b"),
			).rejects.toThrow("Quote not found in current organization.");
		});

		it("should throw NOT_FOUND when automation rule belongs to different organization", async () => {
			mockDb.query.automationRules.findFirst.mockResolvedValue(null);

			await expect(
				getAutomationRuleById(mockDb, "org-tenant-a", "rule-of-tenant-b"),
			).rejects.toThrow("Automation rule not found in current organization.");
		});

		it("should throw NOT_FOUND when tenant member does not belong to organization", async () => {
			mockDb.query.organizationMembers.findFirst.mockResolvedValue(null);

			await expect(
				getTenantMember(mockDb, "org-tenant-a", "user-outside-org"),
			).rejects.toThrow("Member not found in current organization.");
		});
	});
});
