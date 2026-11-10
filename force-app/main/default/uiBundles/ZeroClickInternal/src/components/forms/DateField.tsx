import { useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { Calendar } from "../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

type DateFieldProps = {
	id: string;
	/** "YYYY-MM-DD" or "" (the same format the API already uses). */
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	invalid?: boolean;
	labelledBy?: string;
	describedBy?: string;
};

export function toIsoDate(date: Date): string {
	return [
		date.getFullYear(),
		String(date.getMonth() + 1).padStart(2, "0"),
		String(date.getDate()).padStart(2, "0"),
	].join("-");
}

export function parseIsoDate(value: string): Date | undefined {
	const [year, month, day] = value.split("-").map(Number);
	if (!year || !month || !day) return undefined;
	return new Date(year, month - 1, day);
}

function addDays(days: number): Date {
	const date = new Date();
	date.setHours(0, 0, 0, 0);
	date.setDate(date.getDate() + days);
	return date;
}

const PRESETS = [
	{ label: "Today", days: 0 },
	{ label: "Tomorrow", days: 1 },
	{ label: "Next week", days: 7 },
];

/** Date picker: a calendar popover with quick presets, replacing the native mm/dd/yyyy input. */
export default function DateField({ id, value, onChange, placeholder = "Pick a date", invalid = false, labelledBy, describedBy }: DateFieldProps) {
	const [open, setOpen] = useState(false);
	const date = parseIsoDate(value);
	const label = date
		? date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
		: placeholder;

	function pick(next: Date | undefined) {
		onChange(next ? toIsoDate(next) : "");
		setOpen(false);
	}

	return (
		<div className="zc-date-field">
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger asChild>
					<button
						type="button"
						id={id}
						className={`zc-select-trigger${invalid ? " is-invalid" : ""}${date ? "" : " is-empty"}`}
						aria-haspopup="dialog"
						aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
						aria-describedby={describedBy}
						aria-invalid={invalid || undefined}
					>
						<CalendarDays className="zc-select-icon" size={15} aria-hidden="true" />
						<span className="zc-select-value">{label}</span>
					</button>
				</PopoverTrigger>
				<PopoverContent align="start" sideOffset={6} collisionPadding={12} className="zc-menu zc-date-menu">
					<div className="zc-date-presets" role="group" aria-label="Quick dates">
						{PRESETS.map(({ label: presetLabel, days }) => (
							<button key={presetLabel} type="button" className="zc-date-preset" onClick={() => pick(addDays(days))}>
								{presetLabel}
							</button>
						))}
					</div>
					<Calendar mode="single" selected={date} defaultMonth={date} onSelect={pick} />
				</PopoverContent>
			</Popover>
			{date && (
				<button type="button" className="zc-field-clear" aria-label="Clear due date" title="Clear date" onClick={() => onChange("")}>
					<X size={13} aria-hidden="true" />
				</button>
			)}
		</div>
	);
}
