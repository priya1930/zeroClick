import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

export type SelectOption = {
	value: string;
	label: string;
	/** Secondary line, e.g. a job title. */
	description?: string;
	/** Avatar, dot or icon shown before the label. */
	leading?: ReactNode;
};

type PopoverSelectProps = {
	id: string;
	value: string;
	options: SelectOption[];
	onChange: (value: string) => void;
	placeholder?: string;
	/** Adds a filter box above the list (for long lists such as users). */
	searchable?: boolean;
	searchPlaceholder?: string;
	emptyText?: string;
	disabled?: boolean;
	invalid?: boolean;
	/** id of the visible label, so screen readers announce "Assign to, Jane Doe". */
	labelledBy?: string;
	describedBy?: string;
	/** Icon shown in the closed field when the selected option has no leading element. */
	icon?: ReactNode;
	/** Accessible name when there is no visible label (filter chips, status pills). */
	ariaLabel?: string;
	/** Replaces the default field look, e.g. "lead-filter-chip-main" for a filter chip. */
	triggerClassName?: string;
	showCaret?: boolean;
};

/**
 * Styled dropdown built on the shared Radix popover: keyboard friendly (arrows, Home/End,
 * Enter, Escape), optionally searchable, and rendered in a portal so it is never clipped by
 * dialogs or scroll areas.
 */
export default function PopoverSelect({
	id,
	value,
	options,
	onChange,
	placeholder = "Select…",
	searchable = false,
	searchPlaceholder = "Search…",
	emptyText = "No matches",
	disabled = false,
	invalid = false,
	labelledBy,
	describedBy,
	icon,
	ariaLabel,
	triggerClassName,
	showCaret = true,
}: PopoverSelectProps) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const listRef = useRef<HTMLUListElement>(null);
	const listId = useId();
	const selected = options.find((option) => option.value === value);

	const filtered = useMemo(() => {
		const term = query.trim().toLowerCase();
		if (!term) return options;
		return options.filter((option) => `${option.label} ${option.description ?? ""}`.toLowerCase().includes(term));
	}, [options, query]);

	useEffect(() => {
		if (!open) return;
		listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
	}, [active, open]);

	function handleOpenChange(next: boolean) {
		setOpen(next);
		if (next) {
			setQuery("");
			setActive(Math.max(0, options.findIndex((option) => option.value === value)));
		}
	}

	function choose(nextValue: string) {
		onChange(nextValue);
		setOpen(false);
	}

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		const last = filtered.length - 1;
		if (event.key === "ArrowDown") {
			event.preventDefault();
			setActive((index) => Math.min(last, index + 1));
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			setActive((index) => Math.max(0, index - 1));
		} else if (event.key === "Home") {
			event.preventDefault();
			setActive(0);
		} else if (event.key === "End") {
			event.preventDefault();
			setActive(Math.max(0, last));
		} else if (event.key === "Enter") {
			event.preventDefault();
			const option = filtered[active];
			if (option) choose(option.value);
		}
	}

	return (
		<Popover open={open} onOpenChange={handleOpenChange}>
			<PopoverTrigger asChild disabled={disabled}>
				<button
					type="button"
					id={id}
					className={triggerClassName ?? `zc-select-trigger${invalid ? " is-invalid" : ""}${selected ? "" : " is-empty"}`}
					aria-haspopup="listbox"
					aria-label={ariaLabel}
					aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
					aria-describedby={describedBy}
					aria-invalid={invalid || undefined}
				>
					{selected?.leading ?? icon}
					<span className="zc-select-value">{selected?.label ?? placeholder}</span>
					{showCaret && <ChevronDown className="zc-select-caret" size={14} aria-hidden="true" />}
				</button>
			</PopoverTrigger>
			<PopoverContent
				align="start"
				sideOffset={6}
				collisionPadding={12}
				className="zc-menu"
				onKeyDown={handleKeyDown}
				onOpenAutoFocus={(event) => {
					if (!searchable) {
						event.preventDefault();
						listRef.current?.focus();
					}
				}}
			>
				{searchable && (
					<label className="zc-menu-search">
						<Search size={14} aria-hidden="true" />
						<input
							value={query}
							placeholder={searchPlaceholder}
							aria-label={searchPlaceholder}
							aria-controls={listId}
							aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
							onChange={(event) => {
								setQuery(event.target.value);
								setActive(0);
							}}
						/>
					</label>
				)}
				<ul
					id={listId}
					ref={listRef}
					role="listbox"
					tabIndex={-1}
					className="zc-menu-list"
					aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
				>
					{filtered.map((option, index) => {
						const isSelected = option.value === value;
						return (
							<li
								key={option.value || "__none"}
								id={`${listId}-${index}`}
								data-index={index}
								role="option"
								aria-selected={isSelected}
								className={`zc-option${index === active ? " is-active" : ""}${isSelected ? " is-selected" : ""}`}
								onMouseEnter={() => setActive(index)}
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => choose(option.value)}
							>
								{option.leading}
								<span className="zc-option-text">
									<span>{option.label}</span>
									{option.description && <small>{option.description}</small>}
								</span>
								{isSelected && <Check className="zc-option-check" size={14} aria-hidden="true" />}
							</li>
						);
					})}
					{filtered.length === 0 && <li className="zc-menu-empty" role="presentation">{emptyText}</li>}
				</ul>
			</PopoverContent>
		</Popover>
	);
}
