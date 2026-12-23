import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "~/server/db";
import { outboxJobs } from "~/server/db/schema";
import { dispatchWebhook } from "../dispatch";

vi.mock("~/server/db", () => ({
	db: {
		insert: vi.fn(),
	},
}));

describe("Webhooks Dispatch Utility (Durable Outbox)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("enqueues webhook events into outbox_jobs", async () => {
		const mockReturning = vi.fn().mockResolvedValue([{ id: "job-1" }]);
		const mockValues = vi.fn().mockReturnValue({ returning: mockReturning });
		(db.insert as any).mockReturnValue({ values: mockValues });

		await dispatchWebhook("org-2", "invoice.created", { invoiceId: "inv-1" });

		expect(db.insert).toHaveBeenCalledWith(outboxJobs);
		expect(mockValues).toHaveBeenCalledWith(
			expect.objectContaining({
				organizationId: "org-2",
				jobType: "WEBHOOK",
				status: "PENDING",
				payload: {
					eventType: "invoice.created",
					data: { invoiceId: "inv-1" },
				},
			}),
		);
	});

	it("catches database enqueue errors without crashing the synchronous transaction", async () => {
		(db.insert as any).mockImplementation(() => {
			throw new Error("DB Unavailable");
		});
		const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		await expect(
			dispatchWebhook("org-3", "test.error", {}),
		).resolves.not.toThrow();

		expect(consoleSpy).toHaveBeenCalled();
		consoleSpy.mockRestore();
	});
});
