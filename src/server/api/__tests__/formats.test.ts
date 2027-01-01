import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
}));

import { renderFormatHtml } from "~/lib/document-formats";
import { formatsRouter } from "~/server/api/routers/formats";

describe("Phase 79: Quotation & Invoice Format Builder", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("renders HTML templates with escaped scalar values and structured lineItemsTable", () => {
		const html = renderFormatHtml(
			"<h1>{{clientName}}</h1><div>{{lineItemsTable}}</div><span>{{totalAmount}}</span>",
			{
				clientName: "Acme <script>alert(1)</script>",
				lineItemsTable: "<table><tr><td>Item</td></tr></table>",
				totalAmount: "₹29,500",
			},
		);

		expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
		expect(html).toContain("<table><tr><td>Item</td></tr></table>");
		expect(html).toContain("₹29,500");
	});

	it("creates a custom format via formatsRouter.upsert and sets default atomically", async () => {
		const txUpdateWhere = vi.fn().mockResolvedValue([]);
		const txInsertReturning = vi.fn().mockResolvedValue([
			{
				id: "fmt-1",
				organizationId: "org-1",
				name: "GST Pro Mapped",
				documentType: "INVOICE",
				builderMode: "MAPPED_PAGE",
				isDefault: true,
			},
		]);

		const db = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({ role: "TENANT_OWNER" }),
				},
				organizations: {
					findFirst: vi.fn().mockResolvedValue({ id: "org-1", isActive: true }),
				},
			},
			transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => {
				return cb({
					update: vi.fn().mockReturnValue({
						set: vi.fn().mockReturnValue({ where: txUpdateWhere }),
					}),
					insert: vi.fn().mockReturnValue({
						values: vi.fn().mockReturnValue({ returning: txInsertReturning }),
					}),
				});
			}),
		};

		const caller = formatsRouter.createCaller({
			session: {
				user: {
					id: "usr-1",
					email: "owner@acme.com",
					name: "Owner",
					systemRole: "USER",
					organizationId: "org-1",
				},
				expires: "2099-01-01",
			},
			db,
			impersonatedOrgId: null,
		} as any);

		const created = await caller.upsert({
			name: "GST Pro Mapped",
			documentType: "INVOICE",
			builderMode: "MAPPED_PAGE",
			isDefault: true,
			backgroundImageUrl: "https://example.com/letterhead.png",
			fieldMappings: [
				{
					id: "f1",
					fieldKey: "documentNumber",
					label: "Doc No",
					xPercent: 70,
					yPercent: 12,
					fontSize: 13,
				},
			],
		});

		expect(created?.id).toBe("fmt-1");
		expect(txUpdateWhere).toHaveBeenCalled();
	});
});
