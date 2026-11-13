import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import "../styles/selectMenu.css";

export type SelectOption<T extends string | number> = {
	value: T;
	label: string;
	/** Small text on the right of the option, e.g. a count. */
	meta?: ReactNode;
	/** A coloured dot before the label (any CSS colour). */
	dot?: string;
};

type SelectMenuProps<T extends string | number> = {
	/** Accessible name, also shown as a small caption inside the trigger. */
	label: string;
	icon?: LucideIcon;
	value: T;
	options: SelectOption<T>[];
	onChange: (value: T) => void;
	disabled?: boolean;
	className?: string;
};

/**
 * A themed single-choice dropdown (replaces the browser's native <select>): a pill button that
 * shows the caption and the chosen value, opening a list with a tick on the chosen option.
 * Keyboard: Enter / Space / ↓ open; ↑ ↓ Home End move; Enter picks; Escape or Tab closes;
 * typing a letter jumps to the next option starting with it.
 */
export default function SelectMenu<T extends string | number>({
	label,
	icon: Icon,
	value,
	options,
	onChange,
	disabled,
	className,
}: SelectMenuProps<T>) {
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);
	const [alignRight, setAlignRight] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLUListElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const listId = useId();
	const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
	const selected = options[selectedIndex];

	useEffect(() => {
		if (!open) return undefined;
		function handlePointerDown(event: PointerEvent) {
			if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
		}
		document.addEventListener("pointerdown", handlePointerDown);
		return () => document.removeEventListener("pointerdown", handlePointerDown);
	}, [open]);

	// Open towards the side with room, and keep the active option in view.
	useLayoutEffect(() => {
		if (!open) return;
		const trigger = triggerRef.current?.getBoundingClientRect();
		const list = listRef.current;
		if (trigger && list) setAlignRight(trigger.left + list.offsetWidth > window.innerWidth - 12);
		list?.focus({ preventScroll: true });
	}, [open]);

	useEffect(() => {
		if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
	}, [active, open]);

	function show() {
		if (disabled) return;
		setActive(selectedIndex);
		setOpen(true);
	}

	function close(focusTrigger = true) {
		setOpen(false);
		if (focusTrigger) triggerRef.current?.focus();
	}

	function choose(index: number) {
		const option = options[index];
		if (!option) return;
		if (option.value !== value) onChange(option.value);
		close();
	}

	function handleTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
		if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
			event.preventDefault();
			show();
		}
	}

	function handleListKey(event: KeyboardEvent<HTMLUListElement>) {
		const last = options.length - 1;
		if (event.key === "ArrowDown") setActive((index) => Math.min(index + 1, last));
		else if (event.key === "ArrowUp") setActive((index) => Math.max(index - 1, 0));
		else if (event.key === "Home") setActive(0);
		else if (event.key === "End") setActive(last);
		else if (event.key === "Enter" || event.key === " ") choose(active);
		else if (event.key === "Escape") close();
		else if (event.key === "Tab") { close(false); return; }
		else if (event.key.length === 1 && /\S/.test(event.key)) {
			// Type-ahead: next option whose label starts with the letter.
			const letter = event.key.toLocaleLowerCase();
			const order = [...options.slice(active + 1), ...options.slice(0, active + 1)];
			const match = order.find((option) => option.label.toLocaleLowerCase().startsWith(letter));
			if (match) setActive(options.indexOf(match));
		} else return;
		event.preventDefault();
	}

	return (
		<div className={`zc-select${open ? " is-open" : ""}${className ? ` ${className}` : ""}`} ref={rootRef}>
			<button
				ref={triggerRef}
				type="button"
				className="zc-select-trigger"
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls={open ? listId : undefined}
				aria-label={`${label}: ${selected?.label ?? ""}`}
				disabled={disabled}
				onClick={() => (open ? close(false) : show())}
				onKeyDown={handleTriggerKey}
			>
				{Icon && <Icon size={15} className="zc-select-icon" aria-hidden="true" />}
				<span className="zc-select-text">
					<span className="zc-select-caption">{label}</span>
					<span className="zc-select-value">
						{selected?.dot && <span className="zc-select-dot" style={{ background: selected.dot }} aria-hidden="true" />}
						{selected?.label}
					</span>
				</span>
				<ChevronDown size={15} className="zc-select-caret" aria-hidden="true" />
			</button>

			{open && (
				<ul
					ref={listRef}
					id={listId}
					role="listbox"
					tabIndex={-1}
					aria-label={label}
					aria-activedescendant={`${listId}-${active}`}
					className={`zc-select-list${alignRight ? " is-right" : ""}`}
					onKeyDown={handleListKey}
				>
					{options.map((option, index) => {
						const isSelected = option.value === value;
						return (
							<li
								key={String(option.value)}
								id={`${listId}-${index}`}
								role="option"
								aria-selected={isSelected}
								className={`zc-select-option${isSelected ? " is-selected" : ""}${index === active ? " is-active" : ""}`}
								onPointerEnter={() => setActive(index)}
								onClick={() => choose(index)}
							>
								<span className="zc-select-check" aria-hidden="true">{isSelected && <Check size={14} strokeWidth={2.6} />}</span>
								{option.dot && <span className="zc-select-dot" style={{ background: option.dot }} aria-hidden="true" />}
								<span className="zc-select-option-label">{option.label}</span>
								{option.meta !== undefined && <span className="zc-select-meta">{option.meta}</span>}
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}
