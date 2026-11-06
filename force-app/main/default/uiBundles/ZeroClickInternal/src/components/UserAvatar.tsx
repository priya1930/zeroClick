import { useState, type CSSProperties } from "react";
import { UserRound } from "lucide-react";
import { hasCustomPhoto } from "../api/userDirectory";

export function userInitials(name: string | null | undefined): string {
	const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
	return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

type UserAvatarProps = {
	name: string | null | undefined;
	/** Salesforce photo URL; the default silhouette and broken images fall back to initials. */
	photoUrl?: string | null;
	/** Base class for both the photo and the initials, e.g. "zc-avatar" or "note-avatar". */
	className?: string;
	style?: CSSProperties;
	title?: string;
	/** What to show without a photo: initials (default) or a person icon (used for your own avatar). */
	fallback?: "initials" | "icon";
};

/** A person's Salesforce profile photo, or their initials (or a person icon) when they have none. */
export default function UserAvatar({ name, photoUrl, className = "zc-avatar", style, title, fallback = "initials" }: UserAvatarProps) {
	// Remembers which URL failed to load, so a new photo URL is tried again automatically.
	const [failedUrl, setFailedUrl] = useState("");

	if (hasCustomPhoto(photoUrl) && failedUrl !== photoUrl) {
		return (
			<img
				className={`${className} is-photo`}
				src={photoUrl}
				alt=""
				title={title}
				style={style}
				loading="lazy"
				referrerPolicy="no-referrer"
				onError={() => setFailedUrl(photoUrl)}
			/>
		);
	}
	if (fallback === "icon") {
		return (
			<span className={`${className} is-icon`} style={style} title={title} aria-hidden="true">
				<UserRound className="zc-avatar-icon" strokeWidth={2} aria-hidden="true" />
			</span>
		);
	}
	return <span className={className} style={style} title={title} aria-hidden="true">{userInitials(name)}</span>;
}
