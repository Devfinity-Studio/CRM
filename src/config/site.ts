import { z } from "zod";

export const siteConfigSchema = z.object({
	name: z.string().min(1),
	tagline: z.string().min(1),
	domain: z.string().min(1),
	supportEmail: z.string().email(),
	fromEmail: z.string().min(1),
	defaultCurrency: z.string().min(3).max(3),
	defaultCountry: z.string().min(2).max(2),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;

export const SITE_CONFIG: SiteConfig = siteConfigSchema.parse({
	name: "DevCRM",
	tagline: "Flagship B2B CRM, Sales Pipeline & Revenue Platform",
	domain: "crm.devfinity.net",
	supportEmail: "support@devfinity.net",
	fromEmail: "DevCRM <noreply@devfinity.net>",
	defaultCurrency: "INR",
	defaultCountry: "IN",
});
