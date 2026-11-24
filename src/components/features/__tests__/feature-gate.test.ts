import React from "react";
import { describe, expect, it } from "vitest";
import { FeatureGate } from "../FeatureGate";

describe("FeatureGate Component", () => {
	it("renders children when feature is included in activeFeatures", () => {
		const result = FeatureGate({
			feature: "deals",
			activeFeatures: ["deals", "invoicing"],
			children: "Deals View Content",
			fallback: "Feature Inactive",
		});

		expect(result).toEqual(
			React.createElement(React.Fragment, null, "Deals View Content"),
		);
	});

	it("renders fallback when feature is not included in activeFeatures", () => {
		const result = FeatureGate({
			feature: "deals",
			activeFeatures: ["invoicing"],
			children: "Deals View Content",
			fallback: "Feature Inactive",
		});

		expect(result).toEqual(
			React.createElement(React.Fragment, null, "Feature Inactive"),
		);
	});

	it("renders null fallback when feature is disabled and no fallback is specified", () => {
		const result = FeatureGate({
			feature: "deals",
			activeFeatures: [],
			children: "Deals View Content",
		});

		expect(result).toEqual(React.createElement(React.Fragment, null, null));
	});

	it("renders children unconditionally when activeFeatures is not provided", () => {
		const result = FeatureGate({
			feature: "deals",
			children: "Default Render Content",
		});

		expect(result).toEqual(
			React.createElement(React.Fragment, null, "Default Render Content"),
		);
	});
});
