import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

import { crmRouter } from "../routers/crm";
import { dealsRouter } from "../routers/deals";
import { marketingRouter } from "../routers/marketing";

function createBaseCtx(overrides: { organizationId?: string; db?: any } = {}) {
	const orgId = overrides.organizationId ?? "org-1";
	return {
		headers: new Headers(),
		impersonatedOrgId: null,
		session: {
			user: {
				id: "user-1",
				email: "owner@acme.test",
				name: "Owner",
				systemRole: "USER" as const,
				organizationId: orgId,
			},
			expires: new Date(Date.now() + 86_400_000).toISOString(),
		},
		db: overrides.db,
	};
}

describe("Multi-Tenancy & CRM Features (Tasks, Deals, Companies, Contacts)", () => {
	it("dealsRouter.getStages rejects a pipelineId that does not belong to the caller organization", async () => {
		const mockDb = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({
						organizationId: "org-alpha",
						role: "OWNER",
					}),
				},
			},
			select: vi.fn().mockReturnValue({
				from: vi.fn().mockReturnValue({
					where: vi.fn().mockResolvedValue([]),
				}),
			}),
		};

		const caller = dealsRouter.createCaller(
			createBaseCtx({ db: mockDb }) as never,
		);

		await expect(
			caller.getStages({ pipelineId: "pipeline-other-org" }),
		).rejects.toThrow(TRPCError);
	});

	it("marketingRouter.createTask persists task scoped to resolved tenant organizationId", async () => {
		const insertedValues: any[] = [];
		const mockDb = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({
						organizationId: "org-alpha",
						role: "OWNER",
					}),
				},
			},
			insert: vi.fn().mockReturnValue({
				values: vi.fn().mockImplementation((vals) => {
					insertedValues.push(vals);
					return {
						returning: vi.fn().mockResolvedValue([
							{
								id: "task-1",
								...vals,
								status: "PENDING",
							},
						]),
					};
				}),
			}),
		};

		const caller = marketingRouter.createCaller(
			createBaseCtx({ organizationId: "org-alpha", db: mockDb }) as never,
		);

		const created = await caller.createTask({
			title: "Follow up on quote",
			dueDate: new Date("2026-12-31T10:00:00Z"),
			priority: "HIGH",
		});

		expect(created?.id).toBe("task-1");
		expect(insertedValues[0]?.organizationId).toBe("org-alpha");
		expect(insertedValues[0]?.assignedUserId).toBe("user-1");
	});

	it("marketingRouter.toggleTaskStatus and deleteTask reject cross-tenant task IDs", async () => {
		const mockDb = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({
						organizationId: "org-alpha",
						role: "OWNER",
					}),
				},
			},
			update: vi.fn().mockReturnValue({
				set: vi.fn().mockReturnValue({
					where: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([]),
					}),
				}),
			}),
			delete: vi.fn().mockReturnValue({
				where: vi.fn().mockReturnValue({
					returning: vi.fn().mockResolvedValue([]),
				}),
			}),
		};

		const caller = marketingRouter.createCaller(
			createBaseCtx({ organizationId: "org-alpha", db: mockDb }) as never,
		);

		await expect(
			caller.toggleTaskStatus({ taskId: "task-other", status: "COMPLETED" }),
		).rejects.toThrow("Task not found");

		await expect(caller.deleteTask({ taskId: "task-other" })).rejects.toThrow(
			"Task not found",
		);
	});

	it("crmRouter.updateCompany and updateContact return null when entity is outside active tenant", async () => {
		const mockDb = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({ role: "ADMIN" }),
				},
			},
			update: vi.fn().mockReturnValue({
				set: vi.fn().mockReturnValue({
					where: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([]),
					}),
				}),
			}),
		};

		const caller = crmRouter.createCaller(
			createBaseCtx({ organizationId: "org-alpha", db: mockDb }) as never,
		);

		const companyRes = await caller.updateCompany({
			companyId: "comp-other",
			name: "Tampered Name",
		});
		const contactRes = await caller.updateContact({
			contactId: "contact-other",
			qualificationStatus: "SQL",
		});

		expect(companyRes).toBeNull();
		expect(contactRes).toBeNull();
	});
});
