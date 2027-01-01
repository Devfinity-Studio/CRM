"use client";

import {
	DragDropContext,
	Draggable,
	Droppable,
	type DropResult,
} from "@hello-pangea/dnd";
import {
	Check,
	Code2,
	Eye,
	EyeOff,
	GripVertical,
	Image as ImageIcon,
	LayoutTemplate,
	Loader2,
	MapPin,
	Plus,
	Save,
	Star,
	Trash2,
	Upload,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import {
	DEFAULT_FORMAT_BLOCKS,
	DEFAULT_HTML_TEMPLATE,
	type DocumentBuilderMode,
	type DocumentFormatType,
	FORMAT_TEMPLATE_PRESETS,
	FORMAT_VARIABLES,
	type FormatBlock,
	type FormatFieldMapping,
	renderFormatHtml,
} from "~/lib/document-formats";
import { api } from "~/trpc/react";

const SAMPLE_VALUES: Record<string, string> = Object.fromEntries(
	FORMAT_VARIABLES.map((v) => [v.key, v.sample]),
);

export default function DocumentFormatBuilderPage() {
	const utils = api.useUtils();
	const [docType, setDocType] = useState<DocumentFormatType>("INVOICE");
	const { data: savedFormats, isLoading } = api.formats.list.useQuery({
		documentType: docType,
	});

	const [editingId, setEditingId] = useState<string | undefined>(undefined);
	const [name, setName] = useState("Default Tax Invoice Format");
	const [builderMode, setBuilderMode] =
		useState<DocumentBuilderMode>("TEMPLATE");
	const [templateKey, setTemplateKey] = useState("classic_indigo");
	const [accentColor, setAccentColor] = useState("#4F46E5");
	const [isDefault, setIsDefault] = useState(true);
	const [htmlContent, setHtmlContent] = useState(DEFAULT_HTML_TEMPLATE);
	const [headerImageUrl, setHeaderImageUrl] = useState("");
	const [footerImageUrl, setFooterImageUrl] = useState("");
	const [backgroundImageUrl, setBackgroundImageUrl] = useState("");
	const [blocks, setBlocks] = useState<FormatBlock[]>(DEFAULT_FORMAT_BLOCKS);
	const [fieldMappings, setFieldMappings] = useState<FormatFieldMapping[]>([
		{
			id: "m-1",
			fieldKey: "documentNumber",
			label: "Document No.",
			xPercent: 72,
			yPercent: 14,
			fontSize: 13,
		},
		{
			id: "m-2",
			fieldKey: "clientName",
			label: "Client Name",
			xPercent: 10,
			yPercent: 26,
			fontSize: 13,
		},
		{
			id: "m-3",
			fieldKey: "totalAmount",
			label: "Grand Total",
			xPercent: 75,
			yPercent: 76,
			fontSize: 15,
		},
	]);
	const [activeMapFieldKey, setActiveMapFieldKey] = useState("documentNumber");
	const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);

	const getPresignedMutation = api.uploads.getPresignedUrl.useMutation();
	const upsertMutation = api.formats.upsert.useMutation({
		onSuccess: (saved) => {
			toast.success(`Format "${saved?.name ?? name}" saved`);
			if (saved?.id) setEditingId(saved.id);
			void utils.formats.list.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});
	const setDefaultMutation = api.formats.setDefault.useMutation({
		onSuccess: () => {
			toast.success("Default format updated");
			void utils.formats.list.invalidate();
		},
	});
	const deleteMutation = api.formats.delete.useMutation({
		onSuccess: () => {
			toast.success("Format deleted");
			setEditingId(undefined);
			void utils.formats.list.invalidate();
		},
	});

	const handleUploadImage = async (
		file: File,
		target: "header" | "footer" | "background",
	) => {
		try {
			setUploadingTarget(target);
			const { uploadUrl, publicUrl } = await getPresignedMutation.mutateAsync({
				filename: file.name,
				contentType: file.type || "image/png",
				folder: "formats",
			});
			const putRes = await fetch(uploadUrl, {
				method: "PUT",
				headers: { "Content-Type": file.type || "image/png" },
				body: file,
			});
			if (!putRes.ok) throw new Error("Upload failed");
			if (target === "header") setHeaderImageUrl(publicUrl);
			if (target === "footer") setFooterImageUrl(publicUrl);
			if (target === "background") setBackgroundImageUrl(publicUrl);
			toast.success("Image uploaded");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not upload image",
			);
		} finally {
			setUploadingTarget(null);
		}
	};

	const loadFormat = (fmt: NonNullable<typeof savedFormats>[number]) => {
		setEditingId(fmt.id);
		setName(fmt.name);
		setBuilderMode(fmt.builderMode as DocumentBuilderMode);
		setTemplateKey(fmt.templateKey || "classic_indigo");
		setIsDefault(fmt.isDefault);
		setHtmlContent(fmt.htmlContent || DEFAULT_HTML_TEMPLATE);
		setHeaderImageUrl(fmt.headerImageUrl || "");
		setFooterImageUrl(fmt.footerImageUrl || "");
		setBackgroundImageUrl(fmt.backgroundImageUrl || "");
		if (Array.isArray(fmt.blocksConfig) && fmt.blocksConfig.length > 0) {
			setBlocks(fmt.blocksConfig as FormatBlock[]);
		}
		if (Array.isArray(fmt.fieldMappings) && fmt.fieldMappings.length > 0) {
			setFieldMappings(fmt.fieldMappings as FormatFieldMapping[]);
		}
		const style = fmt.styleConfig as { accentColor?: string } | null;
		if (style?.accentColor) setAccentColor(style.accentColor);
	};

	const handleResetNew = () => {
		setEditingId(undefined);
		setName(
			docType === "QUOTE" ? "Custom Quotation Format" : "Custom Invoice Format",
		);
		setIsDefault(false);
	};

	const handleDragEnd = (result: DropResult) => {
		if (!result.destination) return;
		const next = Array.from(blocks);
		const [moved] = next.splice(result.source.index, 1);
		if (!moved) return;
		next.splice(result.destination.index, 0, moved);
		setBlocks(next);
	};

	const handleSave = () => {
		if (!name.trim()) {
			toast.error("Format name is required");
			return;
		}
		upsertMutation.mutate({
			id: editingId,
			name: name.trim(),
			documentType: docType,
			builderMode,
			templateKey,
			isDefault,
			htmlContent,
			headerImageUrl: headerImageUrl || undefined,
			footerImageUrl: footerImageUrl || undefined,
			backgroundImageUrl: backgroundImageUrl || undefined,
			blocksConfig: blocks,
			fieldMappings,
			styleConfig: {
				accentColor,
				fontFamily: "Inter",
				showBorder: true,
			},
		});
	};

	const renderBlockPreview = (blockId: string) => {
		switch (blockId) {
			case "header":
				return (
					<div
						className="flex items-center justify-between border-b pb-3"
						style={{ borderColor: accentColor }}
					>
						<div>
							<p className="text-lg font-bold" style={{ color: accentColor }}>
								Devfinity Studio
							</p>
							<p className="text-xs text-slate-500">GSTIN: 27AABCU9603R1ZM</p>
						</div>
						<Badge style={{ backgroundColor: accentColor }}>
							{docType === "QUOTE" ? "QUOTATION" : "TAX INVOICE"}
						</Badge>
					</div>
				);
			case "doc_meta":
				return (
					<div className="flex justify-between text-xs text-slate-600">
						<span>
							Number:{" "}
							<strong>
								{docType === "QUOTE" ? "QT-2027-001" : "INV-2027-001"}
							</strong>
						</span>
						<span>Date: 01 Jan 2027</span>
					</div>
				);
			case "party_details":
				return (
					<div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
						<strong>Bill To:</strong> Acme Industries Pvt Ltd • Mumbai, MH
					</div>
				);
			case "line_items":
				return (
					<div
						// biome-ignore lint/security/noDangerouslySetInnerHtml: trusted sample preview HTML
						dangerouslySetInnerHTML={{
							__html: SAMPLE_VALUES.lineItemsTable ?? "",
						}}
					/>
				);
			case "totals":
				return (
					<div className="text-right text-xs text-slate-700">
						<div>Subtotal: ₹25,000</div>
						<div>Tax (18%): ₹4,500</div>
						<div className="text-sm font-bold" style={{ color: accentColor }}>
							Total: ₹29,500
						</div>
					</div>
				);
			case "amount_in_words":
				return (
					<div className="text-[11px] text-slate-500 italic">
						In Words: {SAMPLE_VALUES.totalInWords}
					</div>
				);
			case "notes_terms":
				return (
					<div className="text-[11px] text-slate-500">
						Terms: Payment due within 14 days of issue.
					</div>
				);
			case "signature":
				return (
					<div className="pt-4 text-right text-xs font-medium text-slate-700">
						______________________
						<div>Authorized Signatory</div>
					</div>
				);
			case "footer":
				return (
					<div className="border-t pt-2 text-center text-[10px] text-slate-400">
						Thank you for your business! Generated via DevCRM.
					</div>
				);
			default:
				return null;
		}
	};

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Quotation &amp; Invoice Format Builder
						</h1>
						<p className="text-muted-foreground text-sm">
							Build custom formats using Templates, Drag &amp; Drop blocks,
							Header/Footer images, HTML, or Whole-Page Field Mapping.
						</p>
					</div>
					<div className="flex items-center gap-2">
						{(["INVOICE", "QUOTE"] as const).map((t) => (
							<Button
								key={t}
								onClick={() => {
									setDocType(t);
									setEditingId(undefined);
								}}
								size="sm"
								variant={docType === t ? "default" : "outline"}
							>
								{t === "INVOICE" ? "Invoice Formats" : "Quotation Formats"}
							</Button>
						))}
						<Button onClick={handleResetNew} size="sm" variant="outline">
							<Plus className="mr-1.5 h-4 w-4" />
							New Format
						</Button>
						<Button
							disabled={upsertMutation.isPending}
							onClick={handleSave}
							size="sm"
						>
							{upsertMutation.isPending ? (
								<Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
							) : (
								<Save className="mr-1.5 h-4 w-4" />
							)}
							Save Format
						</Button>
					</div>
				</div>

				{/* Saved Formats Strip */}
				<div className="flex flex-wrap items-center gap-2">
					{isLoading ? (
						<Loader2 className="text-primary h-4 w-4 animate-spin" />
					) : (
						savedFormats?.map((fmt) => (
							<div
								className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${
									editingId === fmt.id
										? "border-primary bg-primary/10"
										: "bg-card"
								}`}
								key={fmt.id}
							>
								<button
									className="font-medium hover:underline"
									onClick={() => loadFormat(fmt)}
									type="button"
								>
									{fmt.name}
								</button>
								<Badge className="text-[10px]" variant="outline">
									{fmt.builderMode}
								</Badge>
								{fmt.isDefault ? (
									<Badge className="text-[10px]" variant="default">
										Default
									</Badge>
								) : (
									<button
										onClick={() =>
											setDefaultMutation.mutate({
												id: fmt.id,
												documentType: docType,
											})
										}
										title="Set as default"
										type="button"
									>
										<Star className="text-muted-foreground h-3.5 w-3.5 hover:text-amber-500" />
									</button>
								)}
								<button
									onClick={() => deleteMutation.mutate({ id: fmt.id })}
									title="Delete format"
									type="button"
								>
									<Trash2 className="h-3.5 w-3.5 text-rose-500" />
								</button>
							</div>
						))
					)}
				</div>

				<div className="grid gap-6 lg:grid-cols-12">
					{/* Left Controls: 5 Builder Modes */}
					<Card className="rounded-2xl lg:col-span-5">
						<CardHeader className="space-y-3 pb-3">
							<div className="grid grid-cols-2 gap-3">
								<div>
									<Label className="text-xs">Format Name</Label>
									<Input
										className="mt-1"
										onChange={(e) => setName(e.target.value)}
										value={name}
									/>
								</div>
								<div>
									<Label className="text-xs">Accent Color</Label>
									<div className="mt-1 flex items-center gap-2">
										<input
											className="h-9 w-10 cursor-pointer rounded border p-0.5"
											onChange={(e) => setAccentColor(e.target.value)}
											type="color"
											value={accentColor}
										/>
										<Input
											onChange={(e) => setAccentColor(e.target.value)}
											value={accentColor}
										/>
									</div>
								</div>
							</div>
							<label className="flex cursor-pointer items-center gap-2 text-xs">
								<input
									checked={isDefault}
									onChange={(e) => setIsDefault(e.target.checked)}
									type="checkbox"
								/>
								Set as active default for {docType.toLowerCase()}s
							</label>
						</CardHeader>

						<CardContent>
							<Tabs
								onValueChange={(v) => setBuilderMode(v as DocumentBuilderMode)}
								value={builderMode}
							>
								<TabsList className="grid h-auto w-full grid-cols-5 gap-1 p-1">
									<TabsTrigger
										className="px-1 py-1.5 text-[11px]"
										value="TEMPLATE"
									>
										<LayoutTemplate className="mr-1 h-3 w-3" />
										Templates
									</TabsTrigger>
									<TabsTrigger
										className="px-1 py-1.5 text-[11px]"
										value="DRAG_DROP"
									>
										<GripVertical className="mr-1 h-3 w-3" />
										Drag
									</TabsTrigger>
									<TabsTrigger
										className="px-1 py-1.5 text-[11px]"
										value="HEADER_FOOTER"
									>
										<ImageIcon className="mr-1 h-3 w-3" />
										Hdr/Ftr
									</TabsTrigger>
									<TabsTrigger className="px-1 py-1.5 text-[11px]" value="HTML">
										<Code2 className="mr-1 h-3 w-3" />
										HTML
									</TabsTrigger>
									<TabsTrigger
										className="px-1 py-1.5 text-[11px]"
										value="MAPPED_PAGE"
									>
										<MapPin className="mr-1 h-3 w-3" />
										Map
									</TabsTrigger>
								</TabsList>

								{/* 1. Templates */}
								<TabsContent className="mt-4 space-y-2.5" value="TEMPLATE">
									{FORMAT_TEMPLATE_PRESETS.map((preset) => (
										<button
											className={`flex w-full items-start justify-between rounded-xl border p-3 text-left transition-all ${
												templateKey === preset.key
													? "border-primary bg-primary/5"
													: "hover:bg-muted/40"
											}`}
											key={preset.key}
											onClick={() => {
												setTemplateKey(preset.key);
												setAccentColor(preset.accentColor);
											}}
											type="button"
										>
											<div>
												<div className="flex items-center gap-2 text-sm font-semibold">
													<span
														className="inline-block h-3 w-3 rounded-full"
														style={{ backgroundColor: preset.accentColor }}
													/>
													{preset.name}
												</div>
												<p className="text-muted-foreground mt-0.5 text-xs">
													{preset.description}
												</p>
											</div>
											{templateKey === preset.key && (
												<Check className="text-primary h-4 w-4 shrink-0" />
											)}
										</button>
									))}
								</TabsContent>

								{/* 2. Drag & Drop Blocks */}
								<TabsContent className="mt-4 space-y-2" value="DRAG_DROP">
									<p className="text-muted-foreground text-xs">
										Drag blocks to reorder sections or toggle visibility.
									</p>
									<DragDropContext onDragEnd={handleDragEnd}>
										<Droppable droppableId="format-blocks">
											{(provided) => (
												<div
													className="space-y-1.5"
													ref={provided.innerRef}
													{...provided.droppableProps}
												>
													{blocks.map((blk, idx) => (
														<Draggable
															draggableId={blk.id}
															index={idx}
															key={blk.id}
														>
															{(dragProvided) => (
																<div
																	className="bg-card flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
																	ref={dragProvided.innerRef}
																	{...dragProvided.draggableProps}
																>
																	<div className="flex items-center gap-2">
																		<span
																			className="text-muted-foreground cursor-grab"
																			{...dragProvided.dragHandleProps}
																		>
																			<GripVertical className="h-4 w-4" />
																		</span>
																		<span
																			className={
																				blk.enabled
																					? "font-medium"
																					: "text-muted-foreground line-through"
																			}
																		>
																			{blk.label}
																		</span>
																	</div>
																	<button
																		onClick={() =>
																			setBlocks((prev) =>
																				prev.map((x) =>
																					x.id === blk.id
																						? { ...x, enabled: !x.enabled }
																						: x,
																				),
																			)
																		}
																		type="button"
																	>
																		{blk.enabled ? (
																			<Eye className="h-4 w-4 text-emerald-500" />
																		) : (
																			<EyeOff className="text-muted-foreground h-4 w-4" />
																		)}
																	</button>
																</div>
															)}
														</Draggable>
													))}
													{provided.placeholder}
												</div>
											)}
										</Droppable>
									</DragDropContext>
								</TabsContent>

								{/* 3. Header & Footer Image Uploader */}
								<TabsContent className="mt-4 space-y-4" value="HEADER_FOOTER">
									<div className="space-y-2 rounded-xl border p-3">
										<Label className="text-xs font-semibold">
											Header Image (Banner / Letterhead Top)
										</Label>
										<div className="flex gap-2">
											<Input
												onChange={(e) => setHeaderImageUrl(e.target.value)}
												placeholder="https://... or upload image"
												value={headerImageUrl}
											/>
											<label className="border-input hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 text-xs font-medium">
												{uploadingTarget === "header" ? (
													<Loader2 className="h-3.5 w-3.5 animate-spin" />
												) : (
													<Upload className="h-3.5 w-3.5" />
												)}
												Upload
												<input
													accept="image/*"
													className="hidden"
													onChange={(e) => {
														const f = e.target.files?.[0];
														if (f) void handleUploadImage(f, "header");
													}}
													type="file"
												/>
											</label>
										</div>
									</div>

									<div className="space-y-2 rounded-xl border p-3">
										<Label className="text-xs font-semibold">
											Footer Image (Signatory / Bank / Legal Strip)
										</Label>
										<div className="flex gap-2">
											<Input
												onChange={(e) => setFooterImageUrl(e.target.value)}
												placeholder="https://... or upload image"
												value={footerImageUrl}
											/>
											<label className="border-input hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 text-xs font-medium">
												{uploadingTarget === "footer" ? (
													<Loader2 className="h-3.5 w-3.5 animate-spin" />
												) : (
													<Upload className="h-3.5 w-3.5" />
												)}
												Upload
												<input
													accept="image/*"
													className="hidden"
													onChange={(e) => {
														const f = e.target.files?.[0];
														if (f) void handleUploadImage(f, "footer");
													}}
													type="file"
												/>
											</label>
										</div>
									</div>
								</TabsContent>

								{/* 4. HTML Editor */}
								<TabsContent className="mt-4 space-y-3" value="HTML">
									<div className="flex flex-wrap gap-1.5">
										{FORMAT_VARIABLES.slice(0, 10).map((v) => (
											<button
												className="bg-muted hover:bg-primary/15 rounded px-2 py-0.5 font-mono text-[10px]"
												key={v.key}
												onClick={() =>
													setHtmlContent((prev) => `${prev}{{${v.key}}}`)
												}
												type="button"
											>
												{`{{${v.key}}}`}
											</button>
										))}
									</div>
									<textarea
										className="border-input bg-background min-h-[280px] w-full rounded-xl border p-3 font-mono text-xs"
										onChange={(e) => setHtmlContent(e.target.value)}
										value={htmlContent}
									/>
								</TabsContent>

								{/* 5. Upload Whole Page & Map Fields */}
								<TabsContent className="mt-4 space-y-3" value="MAPPED_PAGE">
									<div className="space-y-2 rounded-xl border p-3">
										<Label className="text-xs font-semibold">
											Whole-Page Letterhead / Form Image
										</Label>
										<div className="flex gap-2">
											<Input
												onChange={(e) => setBackgroundImageUrl(e.target.value)}
												placeholder="Upload full-page A4 scan or paste URL"
												value={backgroundImageUrl}
											/>
											<label className="border-input hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 text-xs font-medium">
												{uploadingTarget === "background" ? (
													<Loader2 className="h-3.5 w-3.5 animate-spin" />
												) : (
													<Upload className="h-3.5 w-3.5" />
												)}
												Upload
												<input
													accept="image/*"
													className="hidden"
													onChange={(e) => {
														const f = e.target.files?.[0];
														if (f) void handleUploadImage(f, "background");
													}}
													type="file"
												/>
											</label>
										</div>
									</div>

									<div className="space-y-2 rounded-xl border p-3">
										<Label className="text-xs font-semibold">
											Select Field, then click anywhere on the A4 preview to pin
										</Label>
										<select
											className="border-input bg-background w-full rounded-md border px-2.5 py-1.5 text-xs"
											onChange={(e) => setActiveMapFieldKey(e.target.value)}
											value={activeMapFieldKey}
										>
											{FORMAT_VARIABLES.map((v) => (
												<option key={v.key} value={v.key}>
													{v.label} ({`{{${v.key}}}`})
												</option>
											))}
										</select>
										<div className="max-h-44 space-y-1.5 overflow-y-auto pt-1">
											{fieldMappings.map((fm) => (
												<div
													className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs"
													key={fm.id}
												>
													<span className="font-medium">{fm.label}</span>
													<div className="flex items-center gap-2">
														<span className="text-muted-foreground font-mono text-[10px]">
															{fm.xPercent.toFixed(0)}%,{" "}
															{fm.yPercent.toFixed(0)}%
														</span>
														<button
															onClick={() =>
																setFieldMappings((prev) =>
																	prev.filter((x) => x.id !== fm.id),
																)
															}
															type="button"
														>
															<Trash2 className="h-3.5 w-3.5 text-rose-500" />
														</button>
													</div>
												</div>
											))}
										</div>
									</div>
								</TabsContent>
							</Tabs>
						</CardContent>
					</Card>

					{/* Right Column: Live A4 Paper Preview */}
					<Card className="rounded-2xl lg:col-span-7">
						<CardHeader className="pb-3">
							<CardTitle className="flex items-center justify-between text-sm">
								<span>Live A4 Document Preview ({builderMode})</span>
								{builderMode === "MAPPED_PAGE" && (
									<span className="text-primary text-xs font-normal">
										Click anywhere on the sheet to place{" "}
										<code className="font-mono">{`{{${activeMapFieldKey}}}`}</code>
									</span>
								)}
							</CardTitle>
						</CardHeader>
						<CardContent>
							{builderMode === "HTML" ? (
								<div
									className="min-h-[560px] rounded-xl bg-white p-4 text-slate-900 shadow-inner"
									// biome-ignore lint/security/noDangerouslySetInnerHtml: user-authored HTML preview with escaped scalar values
									dangerouslySetInnerHTML={{
										__html: renderFormatHtml(htmlContent, SAMPLE_VALUES),
									}}
								/>
							) : builderMode === "MAPPED_PAGE" ? (
								// biome-ignore lint/a11y/useKeyWithClickEvents: canvas coordinate mapping
								// biome-ignore lint/a11y/noStaticElementInteractions: canvas coordinate mapping
								<div
									className="relative min-h-[640px] w-full cursor-crosshair overflow-hidden rounded-xl border bg-white text-slate-900 shadow-inner"
									onClick={(e) => {
										const rect = e.currentTarget.getBoundingClientRect();
										const xPercent = Math.max(
											0,
											Math.min(
												95,
												((e.clientX - rect.left) / rect.width) * 100,
											),
										);
										const yPercent = Math.max(
											0,
											Math.min(
												95,
												((e.clientY - rect.top) / rect.height) * 100,
											),
										);
										const meta = FORMAT_VARIABLES.find(
											(v) => v.key === activeMapFieldKey,
										);
										setFieldMappings((prev) => [
											...prev.filter((m) => m.fieldKey !== activeMapFieldKey),
											{
												id: `m-${Date.now()}`,
												fieldKey: activeMapFieldKey,
												label: meta?.label || activeMapFieldKey,
												xPercent: Math.round(xPercent),
												yPercent: Math.round(yPercent),
												fontSize: 12,
											},
										]);
									}}
									style={{
										backgroundImage: backgroundImageUrl
											? `url(${backgroundImageUrl})`
											: undefined,
										backgroundSize: "cover",
										backgroundPosition: "center",
									}}
								>
									{!backgroundImageUrl && (
										<div className="flex h-[640px] items-center justify-center text-xs text-slate-400">
											Upload a whole-page letterhead image on the left, then
											click here to map fields.
										</div>
									)}
									{fieldMappings.map((fm) => (
										<div
											className="border-primary/50 bg-primary/10 absolute rounded border px-1.5 py-0.5 font-medium text-slate-900 shadow-xs"
											key={fm.id}
											style={{
												left: `${fm.xPercent}%`,
												top: `${fm.yPercent}%`,
												fontSize: `${fm.fontSize}px`,
											}}
										>
											{SAMPLE_VALUES[fm.fieldKey] &&
											fm.fieldKey !== "lineItemsTable"
												? SAMPLE_VALUES[fm.fieldKey]
												: `{{${fm.fieldKey}}}`}
										</div>
									))}
								</div>
							) : (
								<div className="min-h-[560px] space-y-4 rounded-xl border bg-white p-6 text-slate-900 shadow-inner">
									{headerImageUrl && (
										// biome-ignore lint/performance/noImgElement: uploaded header banner
										<img
											alt="Header banner"
											className="max-h-28 w-full rounded-lg object-contain"
											src={headerImageUrl}
										/>
									)}

									{blocks
										.filter((b) => b.enabled)
										.map((b) => (
											<div key={b.id}>{renderBlockPreview(b.id)}</div>
										))}

									{footerImageUrl && (
										// biome-ignore lint/performance/noImgElement: uploaded footer banner
										<img
											alt="Footer banner"
											className="max-h-24 w-full rounded-lg object-contain pt-2"
											src={footerImageUrl}
										/>
									)}
								</div>
							)}
						</CardContent>
					</Card>
				</div>
			</div>
		</DashboardLayout>
	);
}
