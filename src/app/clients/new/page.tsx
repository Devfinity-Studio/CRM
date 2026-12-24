"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { City, Country, State } from "country-state-city";
import {
	ArrowLeft,
	ArrowRight,
	Building2,
	CheckCircle2,
	ChevronRight,
	Download,
	FileText,
	Info,
	Link as LinkIcon,
	Loader2,
	MapPin,
	Plus,
	ShieldCheck,
	Trash2,
	UploadCloud,
	UserCheck,
	Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { isValidPhoneNumber } from "react-phone-number-input";
import { toast } from "sonner";
import * as z from "zod";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { PhoneInput } from "~/components/ui/phone-input";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { api } from "~/trpc/react";

const contactSchema = z.object({
	// Section 1: Basic Info
	logo: z.string().optional(),
	name: z.string().min(1, "Business Name is required"),
	industry: z.string().optional(),
	country: z.string().min(1, "Country is required"),
	city: z.string().optional(),
	defaultCurrency: z.string().optional(),

	// Section 2: Tax Info
	hasGst: z.boolean().default(false),
	gstin: z
		.union([
			z.literal(""),
			z
				.string()
				.regex(
					/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
					"Invalid GSTIN format (e.g. 22AAAAA0000A1Z5)",
				),
		])
		.optional(),
	businessPan: z
		.union([
			z.literal(""),
			z
				.string()
				.regex(
					/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
					"Invalid PAN format (e.g. AAAAA0000A)",
				),
		])
		.optional(),
	extraIds: z
		.array(
			z.object({
				idType: z.string(),
				idValue: z.string(),
			}),
		)
		.default([]),
	clientType: z.enum(["individual", "org"]).default("org").optional(),
	taxTreatment: z.enum(["consumer", "b2b"]).default("b2b").optional(),

	// Section 3: Address Section
	addressCountry: z.string().optional(),
	addressState: z.string().optional(),
	addressCity: z.string().optional(),
	addressStreet: z.string().optional(),
	addressPincode: z
		.union([
			z.literal(""),
			z
				.string()
				.min(4, "Pincode is too short")
				.max(10, "Pincode is too long")
				.regex(/^\d+$/, "Pincode must contain only numbers"),
		])
		.optional(),

	// Section 4: Shipping Details
	shippingAddresses: z
		.array(
			z.object({
				country: z.string(),
				state: z.string(),
				city: z.string(),
				pincode: z
					.string()
					.regex(/^\d*$/, "Pincode must be numeric")
					.optional(),
			}),
		)
		.default([]),

	// Section 6: Additional Details
	alias: z.string().optional(),
	uid: z.string().optional(),
	email: z.string().email("Valid email required").or(z.literal("")).optional(),
	showEmailInInvoice: z.boolean().default(false),
	phone: z
		.union([
			z.literal(""),
			z
				.string()
				.min(10, "Phone number must be at least 10 digits")
				.refine((val) => {
					if (!val) return true;
					return isValidPhoneNumber(val);
				}, "Invalid phone number"),
		])
		.optional(),
	showPhoneInInvoice: z.boolean().default(false),
	paymentDueDays: z.coerce.number().optional(),
	paymentAccount: z.string().optional(),
	upiId: z.string().optional(),
	customFields: z
		.array(
			z.object({
				fieldName: z.string(),
				fieldValue: z.string(),
			}),
		)
		.default([]),

	// Section 7: Attachments
	attachments: z
		.array(
			z.object({
				name: z.string(),
				url: z.string(),
			}),
		)
		.default([]),

	// Linked Contacts / POCs
	existingPocIds: z.array(z.string()).default([]),
	newPocs: z
		.array(
			z.object({
				firstName: z.string().min(1, "First name is required"),
				lastName: z.string().optional(),
				email: z.string().email("Invalid email").optional().or(z.literal("")),
				phone: z.string().optional(),
			}),
		)
		.default([]),
});

type ContactFormValues = z.infer<typeof contactSchema>;

const TAB_CONFIG = [
	{ id: "basic", label: "Basic Info", icon: Building2 },
	{ id: "tax", label: "Tax Info", icon: ShieldCheck },
	{ id: "address", label: "Addresses", icon: MapPin },
	{ id: "details", label: "Details", icon: FileText },
	{ id: "contacts", label: "Contacts", icon: Users },
	{ id: "attachments", label: "Attachments", icon: LinkIcon },
	{ id: "account", label: "Account", icon: UserCheck },
];

export default function NewContactPage() {
	const router = useRouter();
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [activeTab, setActiveTab] = useState("basic");

	const form = useForm<ContactFormValues>({
		resolver: zodResolver(contactSchema) as any,
		mode: "onTouched",
		defaultValues: {
			name: "",
			industry: "",
			country: "",
			city: "",
			hasGst: false,
			gstin: "",
			businessPan: "",
			extraIds: [],
			clientType: "org",
			taxTreatment: "b2b",
			addressCountry: "",
			addressState: "",
			addressCity: "",
			addressStreet: "",
			addressPincode: "",
			shippingAddresses: [],
			existingPocIds: [],
			newPocs: [],
			alias: "",
			uid: "",
			email: "",
			showEmailInInvoice: false,
			phone: "",
			showPhoneInInvoice: false,
			paymentDueDays: undefined,
			paymentAccount: "",
			upiId: "",
			customFields: [],
			attachments: [],
		},
	});

	const { watch, setValue, control } = form;

	const extraIdsArray = useFieldArray({ control, name: "extraIds" });
	const shippingArray = useFieldArray({ control, name: "shippingAddresses" });
	const customFieldsArray = useFieldArray({ control, name: "customFields" });
	const attachmentsArray = useFieldArray({ control, name: "attachments" });
	const pocsArray = useFieldArray({ control, name: "newPocs" });

	const addressCountry = watch("addressCountry");
	const addressState = watch("addressState");
	const hasGst = watch("hasGst");

	const countries = Country.getAllCountries();
	const addressStatesList = addressCountry
		? State.getStatesOfCountry(addressCountry)
		: [];
	const addressCitiesList =
		addressState && addressCountry
			? City.getCitiesOfState(addressCountry, addressState)
			: [];

	const createCompany = api.crm.createCompany.useMutation();
	const createContact = api.crm.createContact.useMutation();
	const nameWatch = form.watch("name");
	const { data: duplicateCompany } = api.crm.getCompanyByName.useQuery(
		{ name: nameWatch },
		{ enabled: !!nameWatch && nameWatch.trim().length > 2 },
	);

	const copyBillingToShipping = () => {
		shippingArray.append({
			country: watch("addressCountry") || "",
			state: watch("addressState") || "",
			city: watch("addressCity") || "",
			pincode: watch("addressPincode") || "",
		});
		toast.success("Billing address copied to shipping");
	};

	const onSubmit = async (data: ContactFormValues) => {
		try {
			setIsSubmitting(true);

			const company = await createCompany.mutateAsync({
				name: data.name,
				industry: data.industry,
				country: data.country,
				defaultCurrency: data.defaultCurrency || undefined,
				hasGst: data.hasGst,
				gstin: data.gstin || undefined,
				businessPan: data.businessPan || undefined,
				clientType: data.clientType,
				taxTreatment: data.taxTreatment,
				extraIds: data.extraIds,
				addressCountry: data.addressCountry,
				addressState: data.addressState,
				addressCity: data.addressCity,
				addressStreet: data.addressStreet,
				addressPincode: data.addressPincode,
				shippingDetails: data.shippingAddresses,
				alias: data.alias,
				uid: data.uid,
				email: data.email,
				phone: data.phone,
				showEmailInInvoice: data.showEmailInInvoice,
				showPhoneInInvoice: data.showPhoneInInvoice,
				paymentDueDays: data.paymentDueDays,
				customFields: data.customFields,
				attachments: data.attachments,
				logoUrl: data.logo,
			});

			if (!company) throw new Error("Failed to create company");

			if (data.newPocs && data.newPocs.length > 0) {
				for (const poc of data.newPocs) {
					await createContact.mutateAsync({
						...poc,
						companyId: company.id,
					});
				}
			}

			toast.success("Client profile created successfully!");
			router.push("/clients");
		} catch (error) {
			toast.error("Failed to save contact profile");
			console.error(error);
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<DashboardLayout>
			<div className="mx-auto max-w-5xl space-y-6 px-3 py-4 sm:px-6 sm:py-8">
				{/* Top Header & Breadcrumb */}
				<div className="border-border flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
					<div className="space-y-1">
						<div className="text-muted-foreground flex items-center gap-2 text-xs sm:text-sm">
							<Link
								className="hover:text-foreground transition-colors"
								href="/clients"
							>
								Clients
							</Link>
							<ChevronRight className="h-3.5 w-3.5" />
							<span className="text-foreground font-medium">New Client</span>
						</div>
						<h1 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
							Add New Client
						</h1>
						<p className="text-muted-foreground text-sm">
							Configure the profile, tax identity, and key accounts for this
							organization.
						</p>
					</div>
					<div className="flex items-center gap-2 self-start sm:self-center">
						<Button asChild className="min-h-[44px] px-4" variant="outline">
							<Link href="/clients">
								<ArrowLeft className="mr-2 h-4 w-4" /> Cancel
							</Link>
						</Button>
					</div>
				</div>

				<Form {...form}>
					<form className="space-y-6" onSubmit={form.handleSubmit(onSubmit)}>
						<Tabs
							className="w-full space-y-6"
							onValueChange={setActiveTab}
							value={activeTab}
						>
							{/* Scrollable Tabs Navigation on Mobile */}
							<div className="no-scrollbar -mx-2 overflow-x-auto px-2 pb-1 sm:mx-0 sm:px-0">
								<TabsList className="border-border bg-muted/40 inline-flex w-auto min-w-full justify-start gap-1 rounded-xl border p-1.5 sm:w-full">
									{TAB_CONFIG.map((t) => {
										const Icon = t.icon;
										return (
											<TabsTrigger
												className="data-[state=active]:bg-background data-[state=active]:text-foreground flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap data-[state=active]:shadow-sm sm:text-sm"
												key={t.id}
												value={t.id}
											>
												<Icon className="text-muted-foreground h-4 w-4 shrink-0" />
												<span>{t.label}</span>
											</TabsTrigger>
										);
									})}
								</TabsList>
							</div>

							{/* TAB 1: BASIC INFO */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="basic"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-6 p-4 sm:p-6">
										<FormField
											control={form.control}
											name="logo"
											render={() => (
												<FormItem>
													<FormLabel className="text-foreground font-semibold">
														Client Logo
													</FormLabel>
													<div className="border-border bg-muted/20 text-muted-foreground hover:border-primary/50 hover:bg-muted/40 flex h-32 w-full max-w-sm cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 transition">
														<UploadCloud className="text-muted-foreground mb-2 h-8 w-8" />
														<span className="text-foreground text-sm font-medium">
															Drag & drop logo here
														</span>
														<span className="text-muted-foreground mt-1 text-xs">
															or click to browse
														</span>
													</div>
													<FormMessage />
												</FormItem>
											)}
										/>

										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
											<FormField
												control={form.control}
												name="country"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Country{" "}
															<span className="text-destructive">*</span>
														</FormLabel>
														<Select
															defaultValue={field.value}
															onValueChange={field.onChange}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px]">
																	<SelectValue placeholder="Select Country" />
																</SelectTrigger>
															</FormControl>
															<SelectContent className="bg-popover text-popover-foreground border-border max-h-[300px]">
																{countries.map((c) => (
																	<SelectItem key={c.isoCode} value={c.isoCode}>
																		{c.name}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="city"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															City / Town
														</FormLabel>
														<FormControl>
															<Input
																className="bg-background border-border text-foreground min-h-[44px]"
																placeholder="e.g. San Francisco"
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
										</div>

										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
											<FormField
												control={form.control}
												name="name"
												render={({ field }) => (
													<FormItem className="flex flex-col">
														<FormLabel className="text-foreground font-semibold">
															Business Name{" "}
															<span className="text-destructive">*</span>
														</FormLabel>
														<FormControl>
															<Input
																className="bg-background border-border text-foreground min-h-[44px]"
																placeholder="Acme Corp"
																{...field}
															/>
														</FormControl>
														{duplicateCompany && (
															<div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 sm:text-sm dark:text-amber-400">
																<Info className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
																<span>
																	A company named{" "}
																	<strong className="font-semibold">
																		{duplicateCompany.name}
																	</strong>{" "}
																	already exists.{" "}
																	<a
																		className="font-medium underline hover:text-amber-600 dark:hover:text-amber-300"
																		href={`/clients/${duplicateCompany.id}`}
																		rel="noreferrer"
																		target="_blank"
																	>
																		View profile
																	</a>
																</span>
															</div>
														)}
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="industry"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Industry
														</FormLabel>
														<Select
															defaultValue={field.value}
															onValueChange={field.onChange}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px]">
																	<SelectValue placeholder="Select Industry" />
																</SelectTrigger>
															</FormControl>
															<SelectContent className="bg-popover text-popover-foreground border-border">
																<SelectItem value="software">
																	Software / IT
																</SelectItem>
																<SelectItem value="finance">Finance</SelectItem>
																<SelectItem value="retail">
																	Retail / E-Commerce
																</SelectItem>
																<SelectItem value="healthcare">
																	Healthcare / Pharma
																</SelectItem>
																<SelectItem value="manufacturing">
																	Manufacturing
																</SelectItem>
																<SelectItem value="other">Other</SelectItem>
															</SelectContent>
														</Select>
														<FormMessage />
													</FormItem>
												)}
											/>
										</div>
									</CardContent>
								</Card>
								<div className="flex justify-end">
									<Button
										className="min-h-[44px] gap-2 px-6"
										onClick={() => setActiveTab("tax")}
										type="button"
									>
										Next Step <ArrowRight className="h-4 w-4" />
									</Button>
								</div>
							</TabsContent>

							{/* TAB 2: TAX INFO */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="tax"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-6 p-4 sm:p-6">
										<FormField
											control={form.control}
											name="hasGst"
											render={({ field }) => (
												<FormItem className="border-border bg-muted/20 flex flex-row items-center justify-between rounded-xl border p-4">
													<div className="space-y-0.5">
														<FormLabel className="text-foreground cursor-pointer text-sm font-semibold sm:text-base">
															Registered for Tax (GST/VAT)?
														</FormLabel>
														<p className="text-muted-foreground text-xs">
															Enable if client issues B2B invoices requiring
															registered tax credentials.
														</p>
													</div>
													<FormControl>
														<Switch
															checked={field.value}
															onCheckedChange={field.onChange}
														/>
													</FormControl>
												</FormItem>
											)}
										/>

										{hasGst && (
											<div className="border-border bg-muted/10 grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-2 sm:gap-6">
												<FormField
													control={form.control}
													name="gstin"
													render={({ field }) => (
														<FormItem>
															<FormLabel className="text-foreground font-semibold">
																GST / Tax Number
															</FormLabel>
															<FormControl>
																<Input
																	className="bg-background border-border text-foreground min-h-[44px] uppercase"
																	placeholder="22AAAAA0000A1Z5"
																	{...field}
																	onChange={(e) =>
																		field.onChange(e.target.value.toUpperCase())
																	}
																/>
															</FormControl>
															<FormMessage />
														</FormItem>
													)}
												/>
												<FormField
													control={form.control}
													name="businessPan"
													render={({ field }) => (
														<FormItem>
															<FormLabel className="text-foreground font-semibold">
																PAN / Legal Tax ID
															</FormLabel>
															<FormControl>
																<Input
																	className="bg-background border-border text-foreground min-h-[44px] uppercase"
																	placeholder="AAAAA0000A"
																	{...field}
																	onChange={(e) =>
																		field.onChange(e.target.value.toUpperCase())
																	}
																/>
															</FormControl>
															<FormMessage />
														</FormItem>
													)}
												/>
											</div>
										)}

										<div className="border-border border-t pt-5">
											<div className="mb-3 flex items-center justify-between">
												<div>
													<FormLabel className="text-foreground font-semibold">
														Additional Tax & Registration IDs
													</FormLabel>
													<p className="text-muted-foreground text-xs">
														Include CIN, IEC, or other regulatory numbers.
													</p>
												</div>
												<Button
													className="min-h-[38px] gap-1.5"
													onClick={() =>
														extraIdsArray.append({ idType: "", idValue: "" })
													}
													size="sm"
													type="button"
													variant="outline"
												>
													<Plus className="h-4 w-4" /> Add Tax ID
												</Button>
											</div>

											{extraIdsArray.fields.map((field, index) => (
												<div
													className="mb-3 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center"
													key={field.id}
												>
													<FormField
														control={form.control}
														name={`extraIds.${index}.idType`}
														render={({ field }) => (
															<FormItem className="flex-1">
																<FormControl>
																	<Input
																		className="bg-background border-border text-foreground min-h-[44px]"
																		placeholder="ID Type (e.g. CIN, MSME)"
																		{...field}
																	/>
																</FormControl>
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`extraIds.${index}.idValue`}
														render={({ field }) => (
															<FormItem className="flex-[2]">
																<FormControl>
																	<Input
																		className="bg-background border-border text-foreground min-h-[44px]"
																		placeholder="Identification Value"
																		{...field}
																	/>
																</FormControl>
															</FormItem>
														)}
													/>
													<Button
														aria-label="Remove tax ID"
														className="text-destructive hover:bg-destructive/10 h-11 w-11 shrink-0 self-end sm:self-center"
														onClick={() => extraIdsArray.remove(index)}
														size="icon"
														type="button"
														variant="ghost"
													>
														<Trash2 className="h-4 w-4" />
													</Button>
												</div>
											))}
										</div>

										<div className="border-border grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-2 sm:gap-6">
											<FormField
												control={form.control}
												name="clientType"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Client Type
														</FormLabel>
														<FormControl>
															<RadioGroup
																className="flex gap-4 pt-2"
																defaultValue={field.value}
																onValueChange={field.onChange}
															>
																<div className="flex items-center space-x-2">
																	<RadioGroupItem id="r1" value="individual" />
																	<Label
																		className="text-foreground cursor-pointer"
																		htmlFor="r1"
																	>
																		Individual
																	</Label>
																</div>
																<div className="flex items-center space-x-2">
																	<RadioGroupItem id="r2" value="org" />
																	<Label
																		className="text-foreground cursor-pointer"
																		htmlFor="r2"
																	>
																		Organization
																	</Label>
																</div>
															</RadioGroup>
														</FormControl>
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="taxTreatment"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Tax Treatment
														</FormLabel>
														<Select
															defaultValue={field.value}
															onValueChange={field.onChange}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px]">
																	<SelectValue placeholder="Select..." />
																</SelectTrigger>
															</FormControl>
															<SelectContent className="bg-popover text-popover-foreground border-border">
																<SelectItem value="consumer">
																	Consumer (B2C)
																</SelectItem>
																<SelectItem value="b2b">
																	Business (B2B)
																</SelectItem>
															</SelectContent>
														</Select>
														<FormMessage />
													</FormItem>
												)}
											/>
										</div>
									</CardContent>
								</Card>
								<div className="flex items-center justify-between gap-3">
									<Button
										className="min-h-[44px] gap-2 px-4"
										onClick={() => setActiveTab("basic")}
										type="button"
										variant="outline"
									>
										<ArrowLeft className="h-4 w-4" /> Previous
									</Button>
									<Button
										className="min-h-[44px] gap-2 px-6"
										onClick={() => setActiveTab("address")}
										type="button"
									>
										Next Step <ArrowRight className="h-4 w-4" />
									</Button>
								</div>
							</TabsContent>

							{/* TAB 3: ADDRESS & SHIPPING */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="address"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-6 p-4 sm:p-6">
										<div className="flex items-center justify-between">
											<div>
												<h3 className="text-foreground text-lg font-semibold">
													Billing Address
												</h3>
												<p className="text-muted-foreground text-xs">
													Official registered address for financial invoices.
												</p>
											</div>
										</div>

										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
											<FormField
												control={form.control}
												name="addressCountry"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Country
														</FormLabel>
														<Select
															defaultValue={field.value}
															onValueChange={(v) => {
																field.onChange(v);
																setValue("addressState", "");
																setValue("addressCity", "");
															}}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px]">
																	<SelectValue placeholder="Select Country" />
																</SelectTrigger>
															</FormControl>
															<SelectContent className="bg-popover text-popover-foreground border-border max-h-[300px]">
																{countries.map((c) => (
																	<SelectItem key={c.isoCode} value={c.isoCode}>
																		{c.name}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="addressState"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															State / Province
														</FormLabel>
														<Select
															defaultValue={field.value}
															disabled={!addressCountry}
															onValueChange={(v) => {
																field.onChange(v);
																setValue("addressCity", "");
															}}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px] disabled:opacity-50">
																	<SelectValue placeholder="Select State" />
																</SelectTrigger>
															</FormControl>
															<SelectContent className="bg-popover text-popover-foreground border-border max-h-[200px]">
																{addressStatesList.map((s) => (
																	<SelectItem key={s.isoCode} value={s.isoCode}>
																		{s.name}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="addressCity"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															City / Town
														</FormLabel>
														<Select
															defaultValue={field.value}
															disabled={!addressState}
															onValueChange={field.onChange}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px] disabled:opacity-50">
																	<SelectValue placeholder="Select City" />
																</SelectTrigger>
															</FormControl>
															<SelectContent className="bg-popover text-popover-foreground border-border max-h-[200px]">
																{addressCitiesList.map((c) => (
																	<SelectItem key={c.name} value={c.name}>
																		{c.name}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="addressPincode"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Postal / Pincode
														</FormLabel>
														<FormControl>
															<Input
																className="bg-background border-border text-foreground min-h-[44px]"
																placeholder="e.g. 94103"
																{...field}
																onChange={(e) => {
																	e.target.value = e.target.value.replace(
																		/\D/g,
																		"",
																	);
																	field.onChange(e);
																}}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
										</div>

										<FormField
											control={form.control}
											name="addressStreet"
											render={({ field }) => (
												<FormItem>
													<FormLabel className="text-foreground font-semibold">
														Street Address
													</FormLabel>
													<FormControl>
														<Input
															className="bg-background border-border text-foreground min-h-[44px]"
															placeholder="123 Business Rd, Suite 400"
															{...field}
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>

										<div className="border-border border-t pt-6">
											<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
												<div>
													<h3 className="text-foreground text-lg font-semibold">
														Shipping Details
													</h3>
													<p className="text-muted-foreground text-xs">
														Warehouse or delivery addresses for physical goods.
													</p>
												</div>
												<Button
													className="min-h-[40px] gap-2 self-start sm:self-auto"
													onClick={copyBillingToShipping}
													size="sm"
													type="button"
													variant="secondary"
												>
													<Download className="h-4 w-4" /> Copy Billing Address
												</Button>
											</div>

											{shippingArray.fields.map((field, index) => (
												<div
													className="group border-border bg-muted/20 relative mb-4 space-y-4 rounded-xl border p-4"
													key={field.id}
												>
													<div className="flex items-center justify-between">
														<span className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
															Shipping Destination #{index + 1}
														</span>
														<Button
															aria-label="Remove shipping destination"
															className="text-destructive hover:bg-destructive/10 h-9 w-9"
															onClick={() => shippingArray.remove(index)}
															size="icon"
															type="button"
															variant="ghost"
														>
															<Trash2 className="h-4 w-4" />
														</Button>
													</div>
													<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
														<FormField
															control={form.control}
															name={`shippingAddresses.${index}.country`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-muted-foreground text-xs">
																		Country
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			{...field}
																		/>
																	</FormControl>
																</FormItem>
															)}
														/>
														<FormField
															control={form.control}
															name={`shippingAddresses.${index}.state`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-muted-foreground text-xs">
																		State
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			{...field}
																		/>
																	</FormControl>
																</FormItem>
															)}
														/>
														<FormField
															control={form.control}
															name={`shippingAddresses.${index}.city`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-muted-foreground text-xs">
																		City
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			{...field}
																		/>
																	</FormControl>
																</FormItem>
															)}
														/>
														<FormField
															control={form.control}
															name={`shippingAddresses.${index}.pincode`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-muted-foreground text-xs">
																		Postal Code
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			{...field}
																		/>
																	</FormControl>
																</FormItem>
															)}
														/>
													</div>
												</div>
											))}
											<Button
												className="min-h-[40px] gap-2"
												onClick={() =>
													shippingArray.append({
														country: "",
														state: "",
														city: "",
														pincode: "",
													})
												}
												size="sm"
												type="button"
												variant="outline"
											>
												<Plus className="h-4 w-4" /> Add Shipping Address
											</Button>
										</div>
									</CardContent>
								</Card>
								<div className="flex items-center justify-between gap-3">
									<Button
										className="min-h-[44px] gap-2 px-4"
										onClick={() => setActiveTab("tax")}
										type="button"
										variant="outline"
									>
										<ArrowLeft className="h-4 w-4" /> Previous
									</Button>
									<Button
										className="min-h-[44px] gap-2 px-6"
										onClick={() => setActiveTab("details")}
										type="button"
									>
										Next Step <ArrowRight className="h-4 w-4" />
									</Button>
								</div>
							</TabsContent>

							{/* TAB 4: ADDITIONAL DETAILS */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="details"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-6 p-4 sm:p-6">
										<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
											<FormField
												control={form.control}
												name="alias"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Alias / Nickname
														</FormLabel>
														<FormControl>
															<Input
																className="bg-background border-border text-foreground min-h-[44px]"
																placeholder="e.g. Acme HQ"
																{...field}
															/>
														</FormControl>
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="uid"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															UID (Auto-generated)
														</FormLabel>
														<FormControl>
															<Input
																className="bg-muted/40 border-border text-muted-foreground min-h-[44px] cursor-not-allowed"
																disabled
																placeholder="Assigned upon creation"
																{...field}
															/>
														</FormControl>
													</FormItem>
												)}
											/>
										</div>

										<div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 sm:items-end sm:gap-6">
											<FormField
												control={form.control}
												name="email"
												render={({ field }) => (
													<FormItem className="flex-1">
														<FormLabel className="text-foreground font-semibold">
															Email Address
														</FormLabel>
														<FormControl>
															<Input
																className="bg-background border-border text-foreground min-h-[44px]"
																placeholder="billing@acme.com"
																type="email"
																{...field}
															/>
														</FormControl>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="showEmailInInvoice"
												render={({ field }) => (
													<FormItem className="border-border bg-muted/20 flex min-h-[44px] flex-row items-center space-y-0 space-x-3 rounded-xl border p-3">
														<FormControl>
															<Checkbox
																checked={field.value}
																onCheckedChange={field.onChange}
															/>
														</FormControl>
														<FormLabel className="text-foreground cursor-pointer text-sm font-normal">
															Show Email in Invoice Header
														</FormLabel>
													</FormItem>
												)}
											/>
										</div>

										<div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 sm:items-end sm:gap-6">
											<FormField
												control={form.control}
												name="phone"
												render={({ field }) => (
													<FormItem className="flex-1">
														<FormLabel className="text-foreground font-semibold">
															Phone Number
														</FormLabel>
														<div className="PhoneInputWrapper">
															<PhoneInput
																className="border-border bg-background text-foreground min-h-[44px] w-full rounded-md border px-3 py-2"
																defaultCountry="US"
																onChange={(v) => field.onChange(v || "")}
																value={field.value}
															/>
														</div>
														<FormMessage />
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="showPhoneInInvoice"
												render={({ field }) => (
													<FormItem className="border-border bg-muted/20 flex min-h-[44px] flex-row items-center space-y-0 space-x-3 rounded-xl border p-3">
														<FormControl>
															<Checkbox
																checked={field.value}
																onCheckedChange={field.onChange}
															/>
														</FormControl>
														<FormLabel className="text-foreground cursor-pointer text-sm font-normal">
															Show Phone in Invoice Header
														</FormLabel>
													</FormItem>
												)}
											/>
										</div>

										<div className="border-border grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-3 sm:gap-6">
											<FormField
												control={form.control}
												name="paymentDueDays"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Default Due (Days)
														</FormLabel>
														<FormControl>
															<Input
																className="bg-background border-border text-foreground min-h-[44px]"
																placeholder="30"
																type="number"
																{...field}
															/>
														</FormControl>
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="paymentAccount"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															Payment Account
														</FormLabel>
														<Select
															defaultValue={field.value}
															disabled
															onValueChange={field.onChange}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px] opacity-60">
																	<SelectValue placeholder="Default Ledger" />
																</SelectTrigger>
															</FormControl>
															<SelectContent>
																<SelectItem value="none">None</SelectItem>
															</SelectContent>
														</Select>
													</FormItem>
												)}
											/>
											<FormField
												control={form.control}
												name="upiId"
												render={({ field }) => (
													<FormItem>
														<FormLabel className="text-foreground font-semibold">
															UPI ID
														</FormLabel>
														<Select
															defaultValue={field.value}
															disabled
															onValueChange={field.onChange}
														>
															<FormControl>
																<SelectTrigger className="bg-background border-border text-foreground min-h-[44px] opacity-60">
																	<SelectValue placeholder="Standard UPI" />
																</SelectTrigger>
															</FormControl>
															<SelectContent>
																<SelectItem value="none">None</SelectItem>
															</SelectContent>
														</Select>
													</FormItem>
												)}
											/>
										</div>

										<div className="border-border border-t pt-5">
											<div className="mb-3 flex items-center justify-between">
												<div>
													<FormLabel className="text-foreground font-semibold">
														Custom Metadata Fields
													</FormLabel>
													<p className="text-muted-foreground text-xs">
														Arbitrary key-value attributes for CRM
														synchronization.
													</p>
												</div>
												<Button
													className="min-h-[38px] gap-1.5"
													onClick={() =>
														customFieldsArray.append({
															fieldName: "",
															fieldValue: "",
														})
													}
													size="sm"
													type="button"
													variant="outline"
												>
													<Plus className="h-4 w-4" /> Add Custom Field
												</Button>
											</div>

											{customFieldsArray.fields.map((field, index) => (
												<div
													className="mb-3 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center"
													key={field.id}
												>
													<FormField
														control={form.control}
														name={`customFields.${index}.fieldName`}
														render={({ field }) => (
															<FormItem className="flex-1">
																<FormControl>
																	<Input
																		className="bg-background border-border text-foreground min-h-[44px]"
																		placeholder="Field Label (e.g. Contract ID)"
																		{...field}
																	/>
																</FormControl>
															</FormItem>
														)}
													/>
													<FormField
														control={form.control}
														name={`customFields.${index}.fieldValue`}
														render={({ field }) => (
															<FormItem className="flex-[2]">
																<FormControl>
																	<Input
																		className="bg-background border-border text-foreground min-h-[44px]"
																		placeholder="Value"
																		{...field}
																	/>
																</FormControl>
															</FormItem>
														)}
													/>
													<Button
														aria-label="Remove field"
														className="text-destructive hover:bg-destructive/10 h-11 w-11 shrink-0 self-end sm:self-center"
														onClick={() => customFieldsArray.remove(index)}
														size="icon"
														type="button"
														variant="ghost"
													>
														<Trash2 className="h-4 w-4" />
													</Button>
												</div>
											))}
										</div>
									</CardContent>
								</Card>
								<div className="flex items-center justify-between gap-3">
									<Button
										className="min-h-[44px] gap-2 px-4"
										onClick={() => setActiveTab("address")}
										type="button"
										variant="outline"
									>
										<ArrowLeft className="h-4 w-4" /> Previous
									</Button>
									<Button
										className="min-h-[44px] gap-2 px-6"
										onClick={() => setActiveTab("contacts")}
										type="button"
									>
										Next Step <ArrowRight className="h-4 w-4" />
									</Button>
								</div>
							</TabsContent>

							{/* TAB 5: CONTACTS */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="contacts"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-4 p-4 sm:p-6">
										<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
											<div>
												<h4 className="text-foreground text-lg font-semibold">
													Linked Contacts (Points of Contact)
												</h4>
												<p className="text-muted-foreground text-xs sm:text-sm">
													Add key stakeholders, finance leads, or billing
													managers.
												</p>
											</div>
											<Button
												className="min-h-[40px] gap-1.5 self-start sm:self-auto"
												onClick={() =>
													pocsArray.append({
														firstName: "",
														lastName: "",
														email: "",
														phone: "",
													})
												}
												size="sm"
												type="button"
												variant="outline"
											>
												<Plus className="h-4 w-4" />
												Add Contact
											</Button>
										</div>

										<div className="space-y-4">
											{pocsArray.fields.map((field, index) => (
												<div
													className="border-border bg-muted/20 space-y-4 rounded-xl border p-4"
													key={field.id}
												>
													<div className="flex items-center justify-between">
														<span className="text-foreground text-xs font-semibold tracking-wider uppercase">
															Contact #{index + 1}
														</span>
														<Button
															aria-label="Remove contact"
															className="text-destructive hover:bg-destructive/10 h-8 w-8"
															onClick={() => pocsArray.remove(index)}
															size="icon"
															type="button"
															variant="ghost"
														>
															<Trash2 className="h-4 w-4" />
														</Button>
													</div>
													<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
														<FormField
															control={form.control}
															name={`newPocs.${index}.firstName`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-foreground text-xs font-medium">
																		First Name{" "}
																		<span className="text-destructive">*</span>
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			placeholder="Jane"
																			{...field}
																		/>
																	</FormControl>
																	<FormMessage />
																</FormItem>
															)}
														/>
														<FormField
															control={form.control}
															name={`newPocs.${index}.lastName`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-foreground text-xs font-medium">
																		Last Name
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			placeholder="Doe"
																			{...field}
																		/>
																	</FormControl>
																	<FormMessage />
																</FormItem>
															)}
														/>
														<FormField
															control={form.control}
															name={`newPocs.${index}.email`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-foreground text-xs font-medium">
																		Email
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			placeholder="jane.doe@acme.com"
																			type="email"
																			{...field}
																		/>
																	</FormControl>
																	<FormMessage />
																</FormItem>
															)}
														/>
														<FormField
															control={form.control}
															name={`newPocs.${index}.phone`}
															render={({ field }) => (
																<FormItem>
																	<FormLabel className="text-foreground text-xs font-medium">
																		Phone
																	</FormLabel>
																	<FormControl>
																		<Input
																			className="bg-background border-border text-foreground min-h-[44px]"
																			placeholder="+1 (555) 000-0000"
																			{...field}
																		/>
																	</FormControl>
																	<FormMessage />
																</FormItem>
															)}
														/>
													</div>
												</div>
											))}
											{pocsArray.fields.length === 0 && (
												<div className="border-border text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
													No individual contacts attached yet. Click &ldquo;Add
													Contact&rdquo; to attach stakeholders.
												</div>
											)}
										</div>
									</CardContent>
								</Card>
								<div className="flex items-center justify-between gap-3">
									<Button
										className="min-h-[44px] gap-2 px-4"
										onClick={() => setActiveTab("details")}
										type="button"
										variant="outline"
									>
										<ArrowLeft className="h-4 w-4" /> Previous
									</Button>
									<Button
										className="min-h-[44px] gap-2 px-6"
										onClick={() => setActiveTab("attachments")}
										type="button"
									>
										Next Step <ArrowRight className="h-4 w-4" />
									</Button>
								</div>
							</TabsContent>

							{/* TAB 6: ATTACHMENTS */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="attachments"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-6 p-4 sm:p-6">
										<div>
											<FormLabel className="text-foreground block text-base font-semibold">
												Client Attachments & Documentation
											</FormLabel>
											<p className="text-muted-foreground text-xs sm:text-sm">
												Upload tax exemption certs, agreements, NDAs, or master
												service contracts.
											</p>
										</div>

										{attachmentsArray.fields.map((field, index) => (
											<div
												className="border-border bg-muted/20 flex flex-col items-stretch gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
												key={field.id}
											>
												<LinkIcon className="text-muted-foreground hidden h-5 w-5 shrink-0 sm:block" />
												<FormField
													control={form.control}
													name={`attachments.${index}.name`}
													render={({ field }) => (
														<FormItem className="flex-1">
															<FormControl>
																<Input
																	className="bg-background border-border text-foreground min-h-[44px]"
																	placeholder="Document Title (e.g. Signed NDA)"
																	{...field}
																/>
															</FormControl>
														</FormItem>
													)}
												/>
												<div className="border-border bg-muted/40 hover:border-primary/50 hover:bg-muted/60 flex min-h-[44px] flex-[2] cursor-pointer items-center justify-center rounded-lg border-2 border-dashed px-4 py-2 transition">
													<span className="text-muted-foreground flex items-center text-xs font-medium">
														<Plus className="mr-1 h-3.5 w-3.5" /> Attach
														Document File
													</span>
												</div>
												<Button
													aria-label="Remove attachment"
													className="text-destructive hover:bg-destructive/10 h-11 w-11 shrink-0 self-end sm:self-center"
													onClick={() => attachmentsArray.remove(index)}
													size="icon"
													type="button"
													variant="ghost"
												>
													<Trash2 className="h-4 w-4" />
												</Button>
											</div>
										))}

										<Button
											className="min-h-[40px] gap-2"
											onClick={() =>
												attachmentsArray.append({ name: "", url: "" })
											}
											size="sm"
											type="button"
											variant="outline"
										>
											<Plus className="h-4 w-4" /> Add Document Row
										</Button>
									</CardContent>
								</Card>
								<div className="flex items-center justify-between gap-3">
									<Button
										className="min-h-[44px] gap-2 px-4"
										onClick={() => setActiveTab("contacts")}
										type="button"
										variant="outline"
									>
										<ArrowLeft className="h-4 w-4" /> Previous
									</Button>
									<Button
										className="min-h-[44px] gap-2 px-6"
										onClick={() => setActiveTab("account")}
										type="button"
									>
										Review & Save <ArrowRight className="h-4 w-4" />
									</Button>
								</div>
							</TabsContent>

							{/* TAB 7: ACCOUNT DETAILS */}
							<TabsContent
								className="space-y-6 focus-visible:outline-none"
								value="account"
							>
								<Card className="border-border bg-card border shadow-sm">
									<CardContent className="space-y-4 p-6 py-12 text-center">
										<div className="bg-primary/10 text-primary mx-auto flex h-14 w-14 items-center justify-center rounded-full">
											<CheckCircle2 className="h-8 w-8" />
										</div>
										<div className="mx-auto max-w-md space-y-1">
											<h3 className="text-foreground text-lg font-semibold">
												Ready to Onboard Client
											</h3>
											<p className="text-muted-foreground text-sm">
												Saving will generate the master organization record,
												wire initial ledger accounts, and register linked
												contact stakeholders.
											</p>
										</div>
									</CardContent>
								</Card>

								<div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
									<Button
										className="order-2 min-h-[44px] gap-2 px-4 sm:order-1"
										onClick={() => setActiveTab("attachments")}
										type="button"
										variant="outline"
									>
										<ArrowLeft className="h-4 w-4" /> Previous
									</Button>
									<Button
										className="order-1 min-h-[44px] gap-2 px-6 font-semibold shadow-md sm:order-2 sm:min-w-[220px]"
										disabled={isSubmitting}
										size="lg"
										type="submit"
									>
										{isSubmitting ? (
											<>
												<Loader2 className="h-4 w-4 animate-spin" />
												Saving Profile...
											</>
										) : (
											<>
												<CheckCircle2 className="h-4 w-4" />
												Save Full Profile
											</>
										)}
									</Button>
								</div>
							</TabsContent>
						</Tabs>
					</form>
				</Form>
			</div>
		</DashboardLayout>
	);
}
