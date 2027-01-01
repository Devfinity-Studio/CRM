"use client";

import {
	DragDropContext,
	Draggable,
	Droppable,
	type DropResult,
} from "@hello-pangea/dnd";
import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	ArrowDown,
	ArrowUp,
	Check,
	Code2,
	Copy,
	Eye,
	EyeOff,
	Gem,
	GripVertical,
	Image as ImageIcon,
	LayoutTemplate,
	Loader2,
	Lock,
	MapPin,
	Maximize2,
	Minimize2,
	Minus,
	Move,
	Plus,
	Save,
	Search,
	Sparkles,
	Star,
	Trash2,
	Type,
	Upload,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "~/components/ui/dialog";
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
	const { data: storeCatalog, isLoading: isStoreLoading } =
		api.formats.getStoreCatalog.useQuery();
	const tenantBranding = storeCatalog?.tenantBranding;
	const [storeFilter, setStoreFilter] = useState<"ALL" | "FREE" | "PREMIUM">(
		"ALL",
	);
	const [storeSearch, setStoreSearch] = useState("");
	const [previewTemplateKey, setPreviewTemplateKey] = useState<string | null>(
		null,
	);
	const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
	const [isModalFullscreen, setIsModalFullscreen] = useState(false);
	const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
		"header",
	);
	const a4CanvasRef = useRef<HTMLDivElement | null>(null);
	const [draggingBlock, setDraggingBlock] = useState<{
		id: string;
		startX: number;
		startY: number;
		origX: number;
		origY: number;
	} | null>(null);

	const updateBlock = (id: string, patch: Partial<FormatBlock>) => {
		setBlocks((prev) =>
			prev.map((b) => (b.id === id ? { ...b, ...patch } : b)),
		);
	};

	const moveBlock = (id: string, dir: -1 | 1) => {
		setBlocks((prev) => {
			const idx = prev.findIndex((b) => b.id === id);
			const nextIdx = idx + dir;
			if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
			const copy = [...prev];
			const [moved] = copy.splice(idx, 1);
			if (moved) copy.splice(nextIdx, 0, moved);
			return copy;
		});
	};

	const duplicateBlock = (id: string) => {
		setBlocks((prev) => {
			const idx = prev.findIndex((b) => b.id === id);
			const target = prev[idx];
			if (!target) return prev;
			const newId = `custom-${Date.now()}`;
			const copy: FormatBlock = {
				...target,
				id: newId,
				kind: target.kind ?? (target.id as FormatBlock["kind"]),
				label: `${target.label} (Copy)`,
				xPercent:
					target.freeform && target.xPercent !== undefined
						? Math.min(85, target.xPercent + 4)
						: target.xPercent,
				yPercent:
					target.freeform && target.yPercent !== undefined
						? Math.min(85, target.yPercent + 4)
						: target.yPercent,
			};
			const next = [...prev];
			next.splice(idx + 1, 0, copy);
			setSelectedBlockId(newId);
			return next;
		});
	};

	const deleteBlock = (id: string) => {
		setBlocks((prev) => prev.filter((b) => b.id !== id));
		if (selectedBlockId === id) setSelectedBlockId(null);
	};

	const addCanvaElement = (
		kind:
			| "custom_text"
			| "custom_badge"
			| "divider"
			| "spacer"
			| "custom_image",
	) => {
		const newId = `el-${Date.now()}`;
		const defaults: Record<typeof kind, Omit<FormatBlock, "id">> = {
			custom_text: {
				kind: "custom_text",
				label: "Text Block",
				enabled: true,
				customText: "Editable Heading or Note",
				subText: "Click to customize font, color, alignment, or position",
				fontSize: 13,
				fontWeight: "medium",
				textAlign: "left",
				textColor: "#0f172a",
				padding: 8,
				widthPercent: 100,
			},
			custom_badge: {
				kind: "custom_badge",
				label: "Badge / Stamp",
				enabled: true,
				customText: "PAID / VERIFIED",
				fontSize: 11,
				fontWeight: "bold",
				textAlign: "center",
				textColor: "#ffffff",
				bgColor: accentColor,
				borderRadius: 999,
				padding: 6,
				widthPercent: 30,
			},
			divider: {
				kind: "divider",
				label: "Divider Line",
				enabled: true,
				borderColor: accentColor,
				borderWidth: 2,
				heightPx: 2,
				widthPercent: 100,
			},
			spacer: {
				kind: "spacer",
				label: "Spacer",
				enabled: true,
				heightPx: 24,
				widthPercent: 100,
			},
			custom_image: {
				kind: "custom_image",
				label: "Image / QR Stamp",
				enabled: true,
				imageUrl: tenantBranding?.logoUrl || "",
				heightPx: 64,
				widthPercent: 30,
				textAlign: "left",
			},
		};
		const newBlock: FormatBlock = { id: newId, ...defaults[kind] };
		setBlocks((prev) => [...prev, newBlock]);
		setSelectedBlockId(newId);
	};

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
	const selectedBlock = blocks.find((b) => b.id === selectedBlockId) ?? null;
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
	const selectStoreTemplateMutation =
		api.formats.selectStoreTemplate.useMutation({
			onSuccess: (saved) => {
				toast.success(
					`Template "${saved?.name ?? "Format"}" set as default with your company branding!`,
				);
				if (saved) {
					loadFormat(saved);
				}
				setPreviewTemplateKey(null);
				void utils.formats.list.invalidate();
				void utils.formats.getStoreCatalog.invalidate();
			},
			onError: (err) => toast.error(err.message),
		});

	const activeTemplateMeta = storeCatalog?.templates.find(
		(t) => t.key === templateKey,
	);
	const isEditingLocked = Boolean(
		editingId && activeTemplateMeta && !activeTemplateMeta.allowEditing,
	);
	const previewTemplate =
		storeCatalog?.templates.find((t) => t.key === previewTemplateKey) ?? null;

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

	const renderBlockPreview = (
		block: FormatBlock,
		customAccent: string = accentColor,
	) => {
		const kind = block.kind ?? (block.id as FormatBlock["kind"]);
		const brandName =
			block.customText || tenantBranding?.orgName || "Your Company Name";
		const brandGstin =
			block.subText ||
			(tenantBranding?.gstin
				? `GSTIN: ${tenantBranding.gstin}`
				: "GSTIN: 27AABCU9603R1ZM");
		const resolvedColor = block.textColor || customAccent;

		const renderInner = () => {
			switch (kind) {
				case "header":
					return (
						<div
							className="flex items-center justify-between gap-3 border-b pb-3"
							style={{ borderColor: block.borderColor || customAccent }}
						>
							<div className="flex items-center gap-3">
								{(block.imageUrl || tenantBranding?.logoUrl) && (
									// biome-ignore lint/performance/noImgElement: tenant company logo
									<img
										alt={brandName}
										className="h-10 max-w-[110px] rounded object-contain"
										src={block.imageUrl || tenantBranding?.logoUrl || ""}
									/>
								)}
								<div>
									<p
										className="font-bold"
										style={{
											color: resolvedColor,
											fontSize: block.fontSize ? `${block.fontSize}px` : "18px",
										}}
									>
										{brandName}
									</p>
									<p className="text-xs text-slate-500">{brandGstin}</p>
									{tenantBranding?.address && (
										<p className="text-[11px] text-slate-400">
											{tenantBranding.address}
										</p>
									)}
								</div>
							</div>
							<Badge style={{ backgroundColor: customAccent }}>
								{docType === "QUOTE" ? "QUOTATION" : "TAX INVOICE"}
							</Badge>
						</div>
					);
				case "doc_meta":
					return (
						<div className="flex justify-between text-xs text-slate-600">
							<span>
								{block.customText || "Number:"}{" "}
								<strong>
									{docType === "QUOTE" ? "QT-2027-001" : "INV-2027-001"}
								</strong>
							</span>
							<span>{block.subText || "Date: 01 Jan 2027"}</span>
						</div>
					);
				case "party_details":
					return (
						<div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
							<strong>{block.customText || "Bill To:"}</strong>{" "}
							{block.subText || "Acme Industries Pvt Ltd • Mumbai, MH"}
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
							<div
								className="text-sm font-bold"
								style={{ color: resolvedColor }}
							>
								{block.customText || "Total: ₹29,500"}
							</div>
						</div>
					);
				case "amount_in_words":
					return (
						<div className="text-[11px] text-slate-500 italic">
							{block.customText || `In Words: ${SAMPLE_VALUES.totalInWords}`}
						</div>
					);
				case "notes_terms":
					return (
						<div className="text-[11px] text-slate-500">
							{block.customText ||
								"Terms: Payment due within 14 days of issue."}
						</div>
					);
				case "signature":
					return (
						<div className="pt-4 text-right text-xs font-medium text-slate-700">
							______________________
							<div>{block.customText || "Authorized Signatory"}</div>
						</div>
					);
				case "footer":
					return (
						<div className="border-t pt-2 text-center text-[10px] text-slate-400">
							{block.customText ||
								"Thank you for your business! Generated via DevCRM."}
						</div>
					);
				case "custom_text":
					return (
						<div>
							<div>
								{renderFormatHtml(
									block.customText || "Editable Text",
									SAMPLE_VALUES,
								)}
							</div>
							{block.subText && (
								<div className="mt-0.5 text-[11px] opacity-80">
									{renderFormatHtml(block.subText, SAMPLE_VALUES)}
								</div>
							)}
						</div>
					);
				case "custom_badge":
					return (
						<span className="inline-block tracking-wide uppercase">
							{block.customText || "BADGE"}
						</span>
					);
				case "divider":
					return (
						<div
							style={{
								height: `${block.heightPx ?? 2}px`,
								backgroundColor: block.borderColor || customAccent,
								width: "100%",
							}}
						/>
					);
				case "spacer":
					return <div style={{ height: `${block.heightPx ?? 24}px` }} />;
				case "custom_image":
					return block.imageUrl ? (
						// biome-ignore lint/performance/noImgElement: custom uploaded image block
						<img
							alt={block.label}
							className="max-w-full rounded object-contain"
							src={block.imageUrl}
							style={{ height: `${block.heightPx ?? 64}px` }}
						/>
					) : (
						<div
							className="flex items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-[11px] text-slate-400"
							style={{ height: `${block.heightPx ?? 64}px` }}
						>
							Upload or paste image URL in Inspector
						</div>
					);
				default:
					return null;
			}
		};

		return (
			<div
				style={{
					fontSize: block.fontSize ? `${block.fontSize}px` : undefined,
					fontWeight: block.fontWeight,
					textAlign: block.textAlign,
					color:
						kind !== "header" && kind !== "totals"
							? block.textColor
							: undefined,
					backgroundColor: block.bgColor,
					borderColor:
						kind !== "header" && kind !== "divider"
							? block.borderColor
							: undefined,
					borderWidth:
						kind !== "divider" && block.borderWidth
							? `${block.borderWidth}px`
							: undefined,
					borderStyle:
						kind !== "divider" && block.borderWidth ? "solid" : undefined,
					borderRadius: block.borderRadius
						? `${block.borderRadius}px`
						: undefined,
					padding:
						block.padding !== undefined ? `${block.padding}px` : undefined,
				}}
			>
				{renderInner()}
			</div>
		);
	};

	const renderA4Sheet = ({
		customAccent = accentColor,
		forceTemplateBlocks = false,
		interactiveMap = false,
	}: {
		customAccent?: string;
		forceTemplateBlocks?: boolean;
		interactiveMap?: boolean;
	} = {}) => {
		if (!forceTemplateBlocks && builderMode === "HTML") {
			return (
				<div
					className="mx-auto aspect-[210/297] w-full max-w-[794px] overflow-auto rounded-sm border bg-white p-8 text-slate-900 shadow-md"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: user-authored HTML preview with escaped scalar values
					dangerouslySetInnerHTML={{
						__html: renderFormatHtml(htmlContent, SAMPLE_VALUES),
					}}
				/>
			);
		}

		if (!forceTemplateBlocks && builderMode === "MAPPED_PAGE") {
			return (
				// biome-ignore lint/a11y/useKeyWithClickEvents: canvas coordinate mapping
				// biome-ignore lint/a11y/noStaticElementInteractions: canvas coordinate mapping
				<div
					className={`relative mx-auto aspect-[210/297] w-full max-w-[794px] overflow-hidden rounded-sm border bg-white text-slate-900 shadow-md ${
						interactiveMap ? "cursor-crosshair" : ""
					}`}
					onClick={(e) => {
						if (!interactiveMap) return;
						const rect = e.currentTarget.getBoundingClientRect();
						const xPercent = Math.max(
							0,
							Math.min(95, ((e.clientX - rect.left) / rect.width) * 100),
						);
						const yPercent = Math.max(
							0,
							Math.min(95, ((e.clientY - rect.top) / rect.height) * 100),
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
						<div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-400">
							Upload a whole-page letterhead image on the left, then click
							anywhere on this A4 sheet to map fields.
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
							{SAMPLE_VALUES[fm.fieldKey] && fm.fieldKey !== "lineItemsTable"
								? SAMPLE_VALUES[fm.fieldKey]
								: `{{${fm.fieldKey}}}`}
						</div>
					))}
				</div>
			);
		}

		const activeBlocks = (
			forceTemplateBlocks ? DEFAULT_FORMAT_BLOCKS : blocks
		).filter((b) => b.enabled);
		const isCanvaInteractive =
			!forceTemplateBlocks && builderMode === "DRAG_DROP" && interactiveMap;
		const flowBlocks = activeBlocks.filter((b) => !b.freeform);
		const freeformBlocks = activeBlocks.filter((b) => b.freeform);
		const bodyBlocks = flowBlocks.filter((b) => b.id !== "footer");
		const footerBlock = flowBlocks.find((b) => b.id === "footer");

		const wrapCanvaBlock = (b: FormatBlock, extraClass = "") => {
			const isSelected = isCanvaInteractive && selectedBlockId === b.id;
			if (!isCanvaInteractive) {
				return (
					<div key={b.id} style={{ width: `${b.widthPercent ?? 100}%` }}>
						{renderBlockPreview(b, customAccent)}
					</div>
				);
			}
			return (
				// biome-ignore lint/a11y/noStaticElementInteractions: Canva canvas block wrapper with nested toolbar buttons
				<div
					className={`group relative rounded transition-all ${
						isSelected
							? "ring-2 ring-cyan-500 ring-offset-2"
							: "hover:ring-1 hover:ring-cyan-400/70"
					} ${b.freeform ? "cursor-move" : "cursor-pointer"} ${extraClass}`}
					key={b.id}
					onClick={(e) => {
						e.stopPropagation();
						setSelectedBlockId(b.id);
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							setSelectedBlockId(b.id);
						}
					}}
					onPointerDown={(e) => {
						if (!b.freeform) return;
						e.stopPropagation();
						setSelectedBlockId(b.id);
						setDraggingBlock({
							id: b.id,
							startX: e.clientX,
							startY: e.clientY,
							origX: b.xPercent ?? 10,
							origY: b.yPercent ?? 10,
						});
					}}
					style={{
						...(b.freeform
							? {
									position: "absolute",
									left: `${b.xPercent ?? 10}%`,
									top: `${b.yPercent ?? 10}%`,
									width: `${b.widthPercent ?? 40}%`,
									zIndex: isSelected ? 30 : 20,
								}
							: {
									width: `${b.widthPercent ?? 100}%`,
								}),
					}}
				>
					{isSelected && (
						<div className="absolute -top-7 right-0 z-40 flex items-center gap-0.5 rounded-md border bg-slate-900 px-1.5 py-0.5 text-[10px] text-white shadow-md">
							{!b.freeform && (
								<>
									<button
										className="rounded p-0.5 hover:bg-slate-700"
										onClick={(e) => {
											e.stopPropagation();
											moveBlock(b.id, -1);
										}}
										title="Move Up"
										type="button"
									>
										<ArrowUp className="h-3 w-3" />
									</button>
									<button
										className="rounded p-0.5 hover:bg-slate-700"
										onClick={(e) => {
											e.stopPropagation();
											moveBlock(b.id, 1);
										}}
										title="Move Down"
										type="button"
									>
										<ArrowDown className="h-3 w-3" />
									</button>
								</>
							)}
							<button
								className={`rounded p-0.5 ${b.freeform ? "bg-cyan-600" : "hover:bg-slate-700"}`}
								onClick={(e) => {
									e.stopPropagation();
									updateBlock(b.id, {
										freeform: !b.freeform,
										xPercent: b.xPercent ?? 12,
										yPercent: b.yPercent ?? 18,
										widthPercent: b.widthPercent ?? 45,
									});
								}}
								title={
									b.freeform
										? "Switch to Flow Layout"
										: "Freeform Drag Anywhere"
								}
								type="button"
							>
								<Move className="h-3 w-3" />
							</button>
							<button
								className="rounded p-0.5 hover:bg-slate-700"
								onClick={(e) => {
									e.stopPropagation();
									duplicateBlock(b.id);
								}}
								title="Duplicate"
								type="button"
							>
								<Copy className="h-3 w-3" />
							</button>
							<button
								className="rounded p-0.5 text-rose-400 hover:bg-slate-700"
								onClick={(e) => {
									e.stopPropagation();
									deleteBlock(b.id);
								}}
								title="Delete Component"
								type="button"
							>
								<Trash2 className="h-3 w-3" />
							</button>
						</div>
					)}
					{renderBlockPreview(b, customAccent)}
				</div>
			);
		};

		return (
			<div
				className="relative mx-auto flex aspect-[210/297] w-full max-w-[794px] flex-col justify-between overflow-hidden rounded-sm border bg-white p-8 text-slate-900 shadow-md"
				onPointerMove={(e) => {
					if (!draggingBlock || !a4CanvasRef.current) return;
					const rect = a4CanvasRef.current.getBoundingClientRect();
					if (rect.width <= 0 || rect.height <= 0) return;
					const dx = ((e.clientX - draggingBlock.startX) / rect.width) * 100;
					const dy = ((e.clientY - draggingBlock.startY) / rect.height) * 100;
					updateBlock(draggingBlock.id, {
						xPercent: Math.max(
							0,
							Math.min(90, Math.round(draggingBlock.origX + dx)),
						),
						yPercent: Math.max(
							0,
							Math.min(92, Math.round(draggingBlock.origY + dy)),
						),
					});
				}}
				onPointerUp={() => setDraggingBlock(null)}
				ref={isCanvaInteractive ? a4CanvasRef : undefined}
			>
				<div className="space-y-4">
					{!forceTemplateBlocks && headerImageUrl && (
						// biome-ignore lint/performance/noImgElement: uploaded header banner
						<img
							alt="Header banner"
							className="max-h-28 w-full rounded-lg object-contain"
							src={headerImageUrl}
						/>
					)}
					{bodyBlocks.map((b) => wrapCanvaBlock(b))}
				</div>

				{freeformBlocks.map((b) => wrapCanvaBlock(b))}

				<div className="mt-auto space-y-3 pt-6">
					{footerBlock && wrapCanvaBlock(footerBlock)}
					{!forceTemplateBlocks && footerImageUrl && (
						// biome-ignore lint/performance/noImgElement: uploaded footer banner
						<img
							alt="Footer banner"
							className="max-h-24 w-full rounded-lg object-contain pt-2"
							src={footerImageUrl}
						/>
					)}
				</div>
			</div>
		);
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
							disabled={upsertMutation.isPending || isEditingLocked}
							onClick={handleSave}
							size="sm"
						>
							{upsertMutation.isPending ? (
								<Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
							) : isEditingLocked ? (
								<Lock className="mr-1.5 h-4 w-4" />
							) : (
								<Save className="mr-1.5 h-4 w-4" />
							)}
							{isEditingLocked ? "Editing Locked" : "Save Format"}
						</Button>
					</div>
				</div>

				{isEditingLocked && (
					<div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
						<div className="flex items-center gap-2">
							<Lock className="h-4 w-4 shrink-0" />
							<span>
								<strong>{activeTemplateMeta?.name}</strong> is a protected store
								template. Your company logo and details are synced
								automatically, but structural editing is locked by Admin.
							</span>
						</div>
					</div>
				)}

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

								{/* 1. E-Commerce Template Store */}
								<TabsContent className="mt-4 space-y-3" value="TEMPLATE">
									<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
										<div className="relative flex-1">
											<Search className="text-muted-foreground absolute top-2.5 left-2.5 h-3.5 w-3.5" />
											<Input
												className="h-8 pl-8 text-xs"
												onChange={(e) => setStoreSearch(e.target.value)}
												placeholder="Search templates..."
												value={storeSearch}
											/>
										</div>
										<div className="flex items-center gap-1">
											{(["ALL", "FREE", "PREMIUM"] as const).map((f) => (
												<Button
													className="h-8 px-2.5 text-[11px]"
													key={f}
													onClick={() => setStoreFilter(f)}
													size="sm"
													type="button"
													variant={storeFilter === f ? "default" : "outline"}
												>
													{f === "ALL" && "All"}
													{f === "FREE" && "Free"}
													{f === "PREMIUM" && (
														<span className="flex items-center gap-1">
															<Gem className="h-3 w-3 text-cyan-400" />
															Pro
														</span>
													)}
												</Button>
											))}
										</div>
									</div>

									{isStoreLoading ? (
										<div className="flex items-center justify-center py-8">
											<Loader2 className="text-primary h-5 w-5 animate-spin" />
										</div>
									) : (
										<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
											{(
												storeCatalog?.templates ??
												FORMAT_TEMPLATE_PRESETS.map((p) => ({
													key: p.key,
													name: p.name,
													category: p.category,
													description: p.description,
													accentColor: p.accentColor,
													headerBg: p.headerBg,
													isPlanGated: p.defaultLocked,
													isLockedForTenant: p.defaultLocked,
													minPlanCode:
														"defaultMinPlan" in p &&
														typeof p.defaultMinPlan === "string"
															? p.defaultMinPlan
															: p.defaultLocked
																? "PRO"
																: "FREE",
													allowEditing: p.defaultAllowEditing,
												}))
											)
												.filter((t) => {
													if (storeFilter === "FREE" && t.isPlanGated)
														return false;
													if (storeFilter === "PREMIUM" && !t.isPlanGated)
														return false;
													if (
														storeSearch.trim() &&
														!`${t.name} ${t.category} ${t.description}`
															.toLowerCase()
															.includes(storeSearch.toLowerCase())
													) {
														return false;
													}
													return true;
												})
												.map((t) => {
													const isSelected = templateKey === t.key;
													return (
														<div
															className={`group flex flex-col justify-between overflow-hidden rounded-xl border transition-all ${
																isSelected
																	? "border-primary ring-primary/25 ring-2"
																	: "hover:border-primary/40"
															}`}
															key={t.key}
														>
															{/* Mini A4 Visual Thumbnail */}
															<button
																className="relative w-full cursor-pointer border-b p-3 text-left transition-colors"
																onClick={() => setPreviewTemplateKey(t.key)}
																style={{ backgroundColor: t.headerBg }}
																type="button"
															>
																<div className="absolute top-2 right-2 flex items-center gap-1">
																	{t.isPlanGated ? (
																		<Badge className="gap-1 bg-cyan-600 text-[10px] text-white hover:bg-cyan-600">
																			<Gem className="h-2.5 w-2.5" />
																			{t.minPlanCode || "PRO"}
																		</Badge>
																	) : (
																		<Badge
																			className="bg-emerald-600/90 text-[10px] text-white"
																			variant="secondary"
																		>
																			Free
																		</Badge>
																	)}
																	{!t.allowEditing && (
																		<Badge
																			className="gap-0.5 bg-slate-900/80 text-[10px] text-white"
																			title="Editing locked by Admin"
																		>
																			<Lock className="h-2.5 w-2.5" />
																		</Badge>
																	)}
																</div>

																<div className="mx-auto w-full rounded-lg border bg-white p-2.5 text-slate-900 shadow-xs">
																	<div
																		className="flex items-center justify-between border-b pb-1.5"
																		style={{ borderColor: t.accentColor }}
																	>
																		<div className="flex items-center gap-1.5">
																			{tenantBranding?.logoUrl ? (
																				// biome-ignore lint/performance/noImgElement: tenant logo thumbnail
																				<img
																					alt={tenantBranding.orgName}
																					className="h-4 w-4 rounded object-contain"
																					src={tenantBranding.logoUrl}
																				/>
																			) : (
																				<span
																					className="inline-block h-3.5 w-3.5 rounded"
																					style={{
																						backgroundColor: t.accentColor,
																					}}
																				/>
																			)}
																			<span
																				className="max-w-[95px] truncate text-[10px] font-bold"
																				style={{ color: t.accentColor }}
																			>
																				{tenantBranding?.orgName ||
																					"Your Company"}
																			</span>
																		</div>
																		<span
																			className="rounded px-1 py-0.5 text-[8px] font-semibold text-white"
																			style={{
																				backgroundColor: t.accentColor,
																			}}
																		>
																			{docType === "QUOTE"
																				? "QUOTE"
																				: "INVOICE"}
																		</span>
																	</div>
																	<div className="mt-2 space-y-1">
																		<div className="h-1.5 w-2/3 rounded bg-slate-200" />
																		<div className="h-1.5 w-full rounded bg-slate-100" />
																		<div className="h-1.5 w-4/5 rounded bg-slate-100" />
																	</div>
																</div>
															</button>

															{/* Store Card Body */}
															<div className="flex flex-1 flex-col justify-between space-y-2.5 p-3">
																<div>
																	<div className="flex items-center justify-between gap-1">
																		<span className="text-xs font-semibold">
																			{t.name}
																		</span>
																		<span className="text-muted-foreground text-[10px]">
																			{t.category}
																		</span>
																	</div>
																	<p className="text-muted-foreground mt-0.5 line-clamp-2 text-[11px]">
																		{t.description}
																	</p>
																</div>

																<div className="flex items-center gap-1.5 pt-1">
																	<Button
																		className="h-7 flex-1 text-[11px]"
																		onClick={() => setPreviewTemplateKey(t.key)}
																		size="sm"
																		type="button"
																		variant="outline"
																	>
																		<Eye className="mr-1 h-3 w-3" />
																		Preview
																	</Button>
																	{t.isLockedForTenant ? (
																		<Button
																			asChild
																			className="h-7 flex-1 bg-cyan-600 text-[11px] text-white hover:bg-cyan-700"
																			size="sm"
																		>
																			<Link href="/billing/upgrade">
																				<Gem className="mr-1 h-3 w-3" />
																				Unlock
																			</Link>
																		</Button>
																	) : (
																		<Button
																			className="h-7 flex-1 text-[11px]"
																			disabled={
																				selectStoreTemplateMutation.isPending
																			}
																			onClick={() =>
																				selectStoreTemplateMutation.mutate({
																					templateKey: t.key,
																					documentType: docType,
																				})
																			}
																			size="sm"
																			type="button"
																			variant={
																				isSelected ? "secondary" : "default"
																			}
																		>
																			{isSelected ? (
																				<>
																					<Check className="mr-1 h-3 w-3" />
																					Active
																				</>
																			) : (
																				"Use"
																			)}
																		</Button>
																	)}
																</div>
															</div>
														</div>
													);
												})}
										</div>
									)}
								</TabsContent>

								{/* 2. Canva-Style Drag & Drop Visual Studio */}
								<TabsContent className="mt-4 space-y-4" value="DRAG_DROP">
									{/* Add Elements Palette */}
									<div className="space-y-2 rounded-xl border p-3">
										<div className="flex items-center justify-between">
											<span className="flex items-center gap-1.5 text-xs font-semibold">
												<Sparkles className="text-primary h-3.5 w-3.5" />
												Add Canvas Elements
											</span>
											<span className="text-muted-foreground text-[10px]">
												Click any block on the A4 sheet to edit
											</span>
										</div>
										<div className="flex flex-wrap gap-1.5">
											<Button
												className="h-7 text-[11px]"
												onClick={() => addCanvaElement("custom_text")}
												size="sm"
												type="button"
												variant="outline"
											>
												<Type className="mr-1 h-3 w-3" />
												Text
											</Button>
											<Button
												className="h-7 text-[11px]"
												onClick={() => addCanvaElement("custom_badge")}
												size="sm"
												type="button"
												variant="outline"
											>
												<Plus className="mr-1 h-3 w-3" />
												Badge
											</Button>
											<Button
												className="h-7 text-[11px]"
												onClick={() => addCanvaElement("divider")}
												size="sm"
												type="button"
												variant="outline"
											>
												<Minus className="mr-1 h-3 w-3" />
												Divider
											</Button>
											<Button
												className="h-7 text-[11px]"
												onClick={() => addCanvaElement("spacer")}
												size="sm"
												type="button"
												variant="outline"
											>
												<Plus className="mr-1 h-3 w-3" />
												Spacer
											</Button>
											<Button
												className="h-7 text-[11px]"
												onClick={() => addCanvaElement("custom_image")}
												size="sm"
												type="button"
												variant="outline"
											>
												<ImageIcon className="mr-1 h-3 w-3" />
												Image
											</Button>
										</div>
									</div>

									{/* Selected Component Inspector */}
									{selectedBlock && (
										<div className="border-primary/30 bg-primary/5 space-y-3 rounded-xl border p-3">
											<div className="flex items-center justify-between gap-2">
												<span className="text-xs font-semibold">
													Editing: {selectedBlock.label}
												</span>
												<div className="flex items-center gap-1">
													<Button
														className="h-6 px-2 text-[10px]"
														onClick={() =>
															updateBlock(selectedBlock.id, {
																freeform: !selectedBlock.freeform,
																xPercent: selectedBlock.xPercent ?? 12,
																yPercent: selectedBlock.yPercent ?? 18,
																widthPercent: selectedBlock.widthPercent ?? 45,
															})
														}
														size="sm"
														type="button"
														variant={
															selectedBlock.freeform ? "default" : "outline"
														}
													>
														<Move className="mr-1 h-3 w-3" />
														{selectedBlock.freeform ? "Freeform" : "Flow"}
													</Button>
													<Button
														className="h-6 px-1.5"
														onClick={() => duplicateBlock(selectedBlock.id)}
														size="sm"
														title="Duplicate"
														type="button"
														variant="outline"
													>
														<Copy className="h-3 w-3" />
													</Button>
													<Button
														className="h-6 px-1.5 text-rose-500"
														onClick={() => deleteBlock(selectedBlock.id)}
														size="sm"
														title="Remove"
														type="button"
														variant="outline"
													>
														<Trash2 className="h-3 w-3" />
													</Button>
												</div>
											</div>

											{/* Content Fields */}
											<div className="grid grid-cols-1 gap-2">
												<div>
													<Label className="text-[11px]">
														Primary Text / Heading
													</Label>
													<Input
														className="mt-1 h-8 text-xs"
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																customText: e.target.value,
															})
														}
														placeholder="Override text or use {{clientName}}"
														value={selectedBlock.customText ?? ""}
													/>
												</div>
												<div>
													<Label className="text-[11px]">
														Secondary Text / Subtext
													</Label>
													<Input
														className="mt-1 h-8 text-xs"
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																subText: e.target.value,
															})
														}
														placeholder="Optional subtitle or details"
														value={selectedBlock.subText ?? ""}
													/>
												</div>
												{(selectedBlock.kind === "custom_image" ||
													selectedBlock.kind === "header" ||
													selectedBlock.id === "header") && (
													<div>
														<Label className="text-[11px]">
															Image / Logo URL
														</Label>
														<Input
															className="mt-1 h-8 text-xs"
															onChange={(e) =>
																updateBlock(selectedBlock.id, {
																	imageUrl: e.target.value,
																})
															}
															placeholder="https://... (leave empty for org logo)"
															value={selectedBlock.imageUrl ?? ""}
														/>
													</div>
												)}
											</div>

											{/* Typography & Alignment */}
											<div className="grid grid-cols-3 gap-2">
												<div>
													<Label className="text-[11px]">Size (px)</Label>
													<Input
														className="mt-1 h-8 text-xs"
														max={48}
														min={9}
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																fontSize: Number(e.target.value) || 12,
															})
														}
														type="number"
														value={selectedBlock.fontSize ?? 13}
													/>
												</div>
												<div>
													<Label className="text-[11px]">Weight</Label>
													<select
														className="border-input bg-background mt-1 h-8 w-full rounded-md border px-2 text-xs"
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																fontWeight: e.target
																	.value as FormatBlock["fontWeight"],
															})
														}
														value={selectedBlock.fontWeight ?? "normal"}
													>
														<option value="normal">Normal</option>
														<option value="medium">Medium</option>
														<option value="semibold">Semibold</option>
														<option value="bold">Bold</option>
													</select>
												</div>
												<div>
													<Label className="text-[11px]">Align</Label>
													<div className="mt-1 flex gap-1">
														{(
															[
																["left", AlignLeft],
																["center", AlignCenter],
																["right", AlignRight],
															] as const
														).map(([align, Icon]) => (
															<Button
																className="h-8 flex-1 px-0"
																key={align}
																onClick={() =>
																	updateBlock(selectedBlock.id, {
																		textAlign: align,
																	})
																}
																size="sm"
																type="button"
																variant={
																	selectedBlock.textAlign === align
																		? "default"
																		: "outline"
																}
															>
																<Icon className="h-3.5 w-3.5" />
															</Button>
														))}
													</div>
												</div>
											</div>

											{/* Colors & Box Styling */}
											<div className="grid grid-cols-3 gap-2">
												<div>
													<Label className="text-[11px]">Text Color</Label>
													<div className="mt-1 flex items-center gap-1">
														<input
															className="h-8 w-8 cursor-pointer rounded border p-0.5"
															onChange={(e) =>
																updateBlock(selectedBlock.id, {
																	textColor: e.target.value,
																})
															}
															type="color"
															value={selectedBlock.textColor ?? "#0f172a"}
														/>
														<Button
															className="h-8 px-1.5 text-[10px]"
															onClick={() =>
																updateBlock(selectedBlock.id, {
																	textColor: undefined,
																})
															}
															size="sm"
															type="button"
															variant="ghost"
														>
															Reset
														</Button>
													</div>
												</div>
												<div>
													<Label className="text-[11px]">Fill Color</Label>
													<div className="mt-1 flex items-center gap-1">
														<input
															className="h-8 w-8 cursor-pointer rounded border p-0.5"
															onChange={(e) =>
																updateBlock(selectedBlock.id, {
																	bgColor: e.target.value,
																})
															}
															type="color"
															value={selectedBlock.bgColor ?? "#ffffff"}
														/>
														<Button
															className="h-8 px-1.5 text-[10px]"
															onClick={() =>
																updateBlock(selectedBlock.id, {
																	bgColor: undefined,
																})
															}
															size="sm"
															type="button"
															variant="ghost"
														>
															Clear
														</Button>
													</div>
												</div>
												<div>
													<Label className="text-[11px]">Border Color</Label>
													<div className="mt-1 flex items-center gap-1">
														<input
															className="h-8 w-8 cursor-pointer rounded border p-0.5"
															onChange={(e) =>
																updateBlock(selectedBlock.id, {
																	borderColor: e.target.value,
																	borderWidth: selectedBlock.borderWidth ?? 1,
																})
															}
															type="color"
															value={selectedBlock.borderColor ?? accentColor}
														/>
														<Button
															className="h-8 px-1.5 text-[10px]"
															onClick={() =>
																updateBlock(selectedBlock.id, {
																	borderColor: undefined,
																	borderWidth: 0,
																})
															}
															size="sm"
															type="button"
															variant="ghost"
														>
															None
														</Button>
													</div>
												</div>
											</div>

											<div className="grid grid-cols-3 gap-2">
												<div>
													<Label className="text-[11px]">
														Width ({selectedBlock.widthPercent ?? 100}%)
													</Label>
													<input
														className="mt-2 w-full"
														max={100}
														min={20}
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																widthPercent: Number(e.target.value),
															})
														}
														type="range"
														value={selectedBlock.widthPercent ?? 100}
													/>
												</div>
												<div>
													<Label className="text-[11px]">
														Padding ({selectedBlock.padding ?? 0}px)
													</Label>
													<input
														className="mt-2 w-full"
														max={32}
														min={0}
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																padding: Number(e.target.value),
															})
														}
														type="range"
														value={selectedBlock.padding ?? 0}
													/>
												</div>
												<div>
													<Label className="text-[11px]">
														Radius ({selectedBlock.borderRadius ?? 0}px)
													</Label>
													<input
														className="mt-2 w-full"
														max={28}
														min={0}
														onChange={(e) =>
															updateBlock(selectedBlock.id, {
																borderRadius: Number(e.target.value),
															})
														}
														type="range"
														value={selectedBlock.borderRadius ?? 0}
													/>
												</div>
											</div>
										</div>
									)}

									{/* Layers Stack */}
									<div className="space-y-1.5">
										<Label className="text-muted-foreground text-[11px]">
											Layers (Drag to reorder or click to inspect)
										</Label>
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
																		className={`bg-card flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
																			selectedBlockId === blk.id
																				? "border-cyan-500 bg-cyan-500/5"
																				: ""
																		}`}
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
																			<button
																				className={`text-left hover:underline ${
																					blk.enabled
																						? "font-medium"
																						: "text-muted-foreground line-through"
																				}`}
																				onClick={() =>
																					setSelectedBlockId(blk.id)
																				}
																				type="button"
																			>
																				{blk.label}
																			</button>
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
									</div>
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
							<CardTitle className="flex flex-wrap items-center justify-between gap-2 text-sm">
								<div className="flex items-center gap-2">
									<span>Live A4 Document Preview ({builderMode})</span>
									<Badge className="text-[10px]" variant="outline">
										A4 • 210 × 297 mm
									</Badge>
								</div>
								<div className="flex items-center gap-2">
									{builderMode === "MAPPED_PAGE" && (
										<span className="text-primary text-xs font-normal">
											Click sheet to place{" "}
											<code className="font-mono">{`{{${activeMapFieldKey}}}`}</code>
										</span>
									)}
									<Button
										onClick={() => setIsFullscreenPreview(true)}
										size="sm"
										type="button"
										variant="outline"
									>
										<Maximize2 className="mr-1.5 h-3.5 w-3.5" />
										Full Screen
									</Button>
								</div>
							</CardTitle>
						</CardHeader>
						<CardContent className="bg-muted/30 rounded-b-2xl p-4 sm:p-6">
							{renderA4Sheet({ interactiveMap: true })}
						</CardContent>
					</Card>
				</div>
			</div>

			{/* Fullscreen Live A4 Preview Modal */}
			<Dialog onOpenChange={setIsFullscreenPreview} open={isFullscreenPreview}>
				<DialogContent className="flex h-[94dvh] max-h-[94dvh] w-[96vw] max-w-[96vw] flex-col rounded-2xl p-0 sm:max-w-[96vw]">
					<DialogHeader className="flex flex-row items-center justify-between border-b px-6 py-4">
						<div>
							<DialogTitle className="flex items-center gap-2 text-base">
								<span>{name}</span>
								<Badge variant="outline">A4 • 210 × 297 mm</Badge>
							</DialogTitle>
							<DialogDescription className="text-xs">
								Full-screen A4 preview for {docType.toLowerCase()}s (
								{builderMode})
							</DialogDescription>
						</div>
						<Button
							onClick={() => setIsFullscreenPreview(false)}
							size="sm"
							type="button"
							variant="outline"
						>
							<Minimize2 className="mr-1.5 h-3.5 w-3.5" />
							Exit Full Screen
						</Button>
					</DialogHeader>
					<div className="bg-muted/40 flex-1 overflow-y-auto p-6 sm:p-10">
						{renderA4Sheet({ interactiveMap: false })}
					</div>
				</DialogContent>
			</Dialog>

			{/* Template Store Preview Modal */}
			<Dialog
				onOpenChange={(open) => {
					if (!open) {
						setPreviewTemplateKey(null);
						setIsModalFullscreen(false);
					}
				}}
				open={!!previewTemplate}
			>
				<DialogContent
					className={
						isModalFullscreen
							? "flex h-[94dvh] max-h-[94dvh] w-[96vw] max-w-[96vw] flex-col rounded-2xl p-0 sm:max-w-[96vw]"
							: "max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-4xl"
					}
				>
					{previewTemplate && (
						<>
							<DialogHeader
								className={isModalFullscreen ? "border-b px-6 py-4" : undefined}
							>
								<div className="flex flex-wrap items-center justify-between gap-2 pr-6">
									<DialogTitle className="flex flex-wrap items-center gap-2">
										<span>{previewTemplate.name}</span>
										<Badge className="text-[10px]" variant="outline">
											A4 • 210 × 297 mm
										</Badge>
										{previewTemplate.isPlanGated ? (
											<Badge className="gap-1 bg-cyan-600 text-white">
												<Gem className="h-3 w-3" />
												{previewTemplate.minPlanCode || "PRO"}
											</Badge>
										) : (
											<Badge className="bg-emerald-600 text-white">Free</Badge>
										)}
										{!previewTemplate.allowEditing && (
											<Badge variant="outline">
												<Lock className="mr-1 h-3 w-3" />
												Editing Locked
											</Badge>
										)}
									</DialogTitle>
									<Button
										onClick={() => setIsModalFullscreen((v) => !v)}
										size="sm"
										type="button"
										variant="outline"
									>
										{isModalFullscreen ? (
											<>
												<Minimize2 className="mr-1.5 h-3.5 w-3.5" />
												Exit Full Screen
											</>
										) : (
											<>
												<Maximize2 className="mr-1.5 h-3.5 w-3.5" />
												Full Screen
											</>
										)}
									</Button>
								</div>
								<DialogDescription>
									{previewTemplate.description} — Previewed live with{" "}
									<strong>{tenantBranding?.orgName || "your company"}</strong>{" "}
									branding.
								</DialogDescription>
							</DialogHeader>

							<div
								className={
									isModalFullscreen
										? "flex-1 overflow-y-auto p-6 sm:p-10"
										: "rounded-xl p-4 sm:p-6"
								}
								style={{ backgroundColor: previewTemplate.headerBg }}
							>
								{renderA4Sheet({
									customAccent: previewTemplate.accentColor,
									forceTemplateBlocks: true,
								})}
							</div>

							<DialogFooter
								className={
									isModalFullscreen ? "gap-2 border-t px-6 py-4" : "gap-2"
								}
							>
								<Button
									onClick={() => {
										setPreviewTemplateKey(null);
										setIsModalFullscreen(false);
									}}
									type="button"
									variant="outline"
								>
									Close
								</Button>
								{previewTemplate.isLockedForTenant ? (
									<Button
										asChild
										className="bg-cyan-600 text-white hover:bg-cyan-700"
									>
										<Link href="/billing/upgrade">
											<Gem className="mr-1.5 h-4 w-4" />
											Upgrade Plan to Unlock
										</Link>
									</Button>
								) : (
									<Button
										disabled={selectStoreTemplateMutation.isPending}
										onClick={() =>
											selectStoreTemplateMutation.mutate({
												templateKey: previewTemplate.key,
												documentType: docType,
											})
										}
										type="button"
									>
										{selectStoreTemplateMutation.isPending ? (
											<Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
										) : (
											<Check className="mr-1.5 h-4 w-4" />
										)}
										Select &amp; Set as Default{" "}
										{docType === "QUOTE" ? "Quotation" : "Invoice"} Format
									</Button>
								)}
							</DialogFooter>
						</>
					)}
				</DialogContent>
			</Dialog>
		</DashboardLayout>
	);
}
