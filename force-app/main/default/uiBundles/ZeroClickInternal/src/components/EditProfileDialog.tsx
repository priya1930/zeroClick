import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Camera, ExternalLink, LoaderCircle, Trash2, Upload, UserRoundPen, X } from "lucide-react";
import {
	EDITABLE_PROFILE_FIELDS,
	loadEditableProfile,
	MAX_PHOTO_BYTES,
	PhotoUploadUnavailableError,
	blobToDataUrl,
	preparePhoto,
	removeProfilePhoto,
	salesforceProfileUrl,
	saveProfileFields,
	uploadProfilePhoto,
	type ProfileFieldName,
	type ProfileValues,
} from "../api/userProfile";
import { hasCustomPhoto, notifyProfileUpdated } from "../api/userDirectory";
import { useAnimatedClose } from "../hooks/useAnimatedClose";
import UserAvatar from "./UserAvatar";
import "../styles/editProfile.css";

type EditProfileDialogProps = {
	userId: string;
	name: string;
	photoUrl: string;
	onClose: () => void;
	/** Called after a successful save, before the dialog closes. */
	onSaved?: () => void;
	/** A field to focus once the form has loaded, e.g. "Phone" when opened from an "Add phone" link. */
	focusField?: string;
};

type Errors = Partial<Record<ProfileFieldName | "photo" | "form", string>>;

/** After the user changes their photo in Salesforce, refresh every avatar when they come back. */
function refreshWhenBack() {
	window.addEventListener("focus", () => notifyProfileUpdated(), { once: true });
}

function validate(values: ProfileValues, visible: Set<ProfileFieldName>): Errors {
	const errors: Errors = {};
	if (visible.has("LastName") && !values.LastName?.trim()) errors.LastName = "Last name is required.";
	(["Phone", "MobilePhone"] as const).forEach((name) => {
		const value = values[name]?.trim();
		if (value && !/^[+()\d\s.-]{5,40}$/.test(value)) errors[name] = "Use digits, spaces and + ( ) - only.";
	});
	const linkedIn = values.LinkedIn__c?.trim();
	if (linkedIn && !/^(https?:\/\/)?([\w-]+\.)*linkedin\.com\/\S+$/i.test(linkedIn)) {
		errors.LinkedIn__c = "Enter a linkedin.com profile link.";
	}
	return errors;
}

/**
 * Edit the signed-in user's Salesforce profile: details are saved to the User record through the
 * UI API, and a new photo is uploaded with the Connect API. Every avatar in the app refreshes.
 */
export default function EditProfileDialog({ userId, name, photoUrl, onClose, onSaved, focusField }: EditProfileDialogProps) {
	const [closing, requestClose] = useAnimatedClose(onClose);
	const [original, setOriginal] = useState<ProfileValues | null>(null);
	const [values, setValues] = useState<ProfileValues>({});
	const [loadError, setLoadError] = useState("");
	const [errors, setErrors] = useState<Errors>({});
	const [saving, setSaving] = useState(false);
	// Photo changes are applied on Save: a new file replaces the photo, or the photo is removed.
	// The cropped, compressed image that will be uploaded, and the same image as a data: URL.
	const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
	const [photoPreview, setPhotoPreview] = useState("");
	const [removePhoto, setRemovePhoto] = useState(false);
	const [preparing, setPreparing] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [photoUnavailable, setPhotoUnavailable] = useState(false);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const dialogRef = useRef<HTMLElement>(null);
	const hasPhoto = hasCustomPhoto(photoUrl);

	useEffect(() => {
		let active = true;
		loadEditableProfile(userId)
			.then((loaded) => {
				if (!active) return;
				setOriginal(loaded);
				setValues(loaded);
				if (focusField) window.setTimeout(() => document.getElementById(`profile-${focusField}`)?.focus(), 60);
			})
			.catch((cause: unknown) => {
				if (active) setLoadError(cause instanceof Error ? cause.message : "Unable to load your profile.");
			});
		return () => { active = false; };
		// focusField is only read when the dialog opens.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [userId]);

	useEffect(() => {
		function handleKey(event: KeyboardEvent) {
			if (event.key === "Escape" && !saving) requestClose();
		}
		document.addEventListener("keydown", handleKey);
		return () => document.removeEventListener("keydown", handleKey);
	}, [requestClose, saving]);

	const visibleFields = useMemo(
		() => EDITABLE_PROFILE_FIELDS.filter(({ apiName }) => original && apiName in original),
		[original]
	);
	const visibleNames = useMemo(() => new Set(visibleFields.map(({ apiName }) => apiName)), [visibleFields]);
	const changes = useMemo(() => {
		if (!original) return {};
		return Object.fromEntries(
			Object.entries(values).filter(([key, value]) => (value ?? "").trim() !== (original[key as ProfileFieldName] ?? "").trim())
		) as ProfileValues;
	}, [original, values]);
	const hasChanges = Object.keys(changes).length > 0 || Boolean(photoBlob) || removePhoto;
	const previewName = [values.FirstName, values.LastName].filter(Boolean).join(" ") || name;

	function update(field: ProfileFieldName, value: string) {
		const next = { ...values, [field]: value };
		setValues(next);
		if (errors[field]) {
			const fresh = validate(next, visibleNames);
			setErrors((current) => ({ ...current, [field]: fresh[field] }));
		}
	}

	// Checks the file and shows the exact square crop that will be uploaded.
	async function acceptPhoto(file: File | null | undefined) {
		if (!file || saving) return;
		if (!/^image\/(jpeg|png|gif|webp)$/.test(file.type)) {
			setErrors((current) => ({ ...current, photo: "Choose a JPG, PNG or GIF image." }));
			return;
		}
		if (file.size > MAX_PHOTO_BYTES) {
			setErrors((current) => ({ ...current, photo: "That image is larger than 10 MB." }));
			return;
		}
		setPreparing(true);
		try {
			const cropped = await preparePhoto(file);
			setPhotoPreview(await blobToDataUrl(cropped));
			setPhotoBlob(cropped);
			setRemovePhoto(false);
			setErrors((current) => ({ ...current, photo: undefined }));
		} catch (cause) {
			setErrors((current) => ({ ...current, photo: cause instanceof Error ? cause.message : "That photo couldn't be used." }));
		} finally {
			setPreparing(false);
		}
	}

	function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		void acceptPhoto(file);
	}

	function undoPhoto() {
		setPhotoPreview("");
		setPhotoBlob(null);
		setRemovePhoto(false);
		setErrors((current) => ({ ...current, photo: undefined }));
	}

	function markPhotoForRemoval() {
		setPhotoPreview("");
		setPhotoBlob(null);
		setRemovePhoto(true);
		setErrors((current) => ({ ...current, photo: undefined }));
	}

	async function handleSubmit(event: FormEvent) {
		event.preventDefault();
		if (saving || !original) return;
		const found = validate(values, visibleNames);
		if (Object.values(found).some(Boolean)) {
			setErrors(found);
			const first = Object.keys(found)[0];
			dialogRef.current?.querySelector<HTMLElement>(`#profile-${first}`)?.focus();
			return;
		}
		setSaving(true);
		setErrors({});
		let detailsSaved = false;
		// Everything that was saved, so every screen can show it at once (see notifyProfileUpdated).
		const savedFields = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value?.trim() ?? ""]));
		const savedName = [values.FirstName?.trim(), values.LastName?.trim()].filter(Boolean).join(" ");
		const detailsUpdate = {
			userId,
			fields: savedFields,
			...("FirstName" in changes || "LastName" in changes ? { name: savedName } : {}),
			...("Title" in changes ? { title: savedFields.Title } : {}),
		};
		try {
			await saveProfileFields(userId, changes);
			detailsSaved = true;
			setOriginal(values);
			if (removePhoto) await removeProfilePhoto(userId);
			else if (photoBlob) await uploadProfilePhoto(userId, photoBlob);
			notifyProfileUpdated({
				...detailsUpdate,
				...(removePhoto ? { photoUrl: null } : photoBlob ? { photoUrl: photoPreview } : {}),
			});
			onSaved?.();
			requestClose();
		} catch (cause) {
			const message = cause instanceof Error ? cause.message : "Unable to save your profile.";
			if (detailsSaved) {
				notifyProfileUpdated(detailsUpdate);
				const unavailable = cause instanceof PhotoUploadUnavailableError;
				setPhotoUnavailable(unavailable);
				const lead = Object.keys(changes).length ? "Your details were saved, but the photo wasn't updated. " : "";
				setErrors({
					photo: unavailable
						? `${lead}Photo upload isn't set up in this Salesforce org yet (the ProfilePhotoRestController Apex class needs deploying). You can change it in Salesforce for now.`
						: `${lead}${message}`,
				});
			} else {
				setErrors({ form: message });
			}
		} finally {
			setSaving(false);
		}
	}

	return createPortal(
		<div
			className={`lead-action-backdrop${closing ? " is-closing" : ""}`}
			role="presentation"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget && !saving) requestClose();
			}}
		>
			<section ref={dialogRef} className="lead-action-dialog profile-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-edit-title">
				<header className="lead-action-dialog-header">
					<div className="note-dialog-heading">
						<span className="note-dialog-icon" aria-hidden="true"><UserRoundPen size={18} /></span>
						<div>
							<h2 id="profile-edit-title">Edit profile</h2>
							<p>Changes are saved to your Salesforce user record.</p>
						</div>
					</div>
					<button type="button" className="lead-action-close" onClick={requestClose} disabled={saving} aria-label="Close edit profile">
						<X size={18} aria-hidden="true" />
					</button>
				</header>

				<form noValidate onSubmit={handleSubmit} aria-busy={saving}>
					<div className="lead-action-dialog-body profile-edit-body">
						<div
							className={`profile-edit-photo${dragging ? " is-dragging" : ""}`}
							onDragOver={(event) => {
								if (saving || !event.dataTransfer.types.includes("Files")) return;
								event.preventDefault();
								setDragging(true);
							}}
							onDragLeave={(event) => {
								if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
							}}
							onDrop={(event) => {
								event.preventDefault();
								setDragging(false);
								void acceptPhoto(event.dataTransfer.files?.[0]);
							}}
						>
							<div className="profile-edit-photo-frame">
								{photoPreview
									? <img className="profile-edit-avatar is-photo" src={photoPreview} alt="New profile photo preview" />
									: <UserAvatar name={previewName} photoUrl={removePhoto ? "" : photoUrl} className="profile-edit-avatar" fallback="icon" />}
								{preparing && <span className="profile-edit-avatar-busy" aria-hidden="true"><LoaderCircle size={20} className="lead-spin" /></span>}
								<button type="button" className="profile-edit-camera" onClick={() => fileInputRef.current?.click()}
									disabled={saving || preparing} aria-label={hasPhoto ? "Change profile photo" : "Upload a profile photo"} title={hasPhoto ? "Change photo" : "Upload photo"}>
									<Camera size={14} aria-hidden="true" />
								</button>
							</div>
							<div className="profile-edit-photo-text">
								<strong>Profile photo</strong>
								<span role="status">
									{removePhoto
										? "Your photo will be removed when you save."
										: photoBlob
											? "New photo ready, cropped to a square. Save to apply it."
											: hasPhoto
												? "This is your current Salesforce photo."
												: "JPG, PNG or GIF up to 10 MB, or drag an image here."}
								</span>
								<div className="profile-edit-photo-actions">
									<button type="button" className="lead-action-secondary" onClick={() => fileInputRef.current?.click()} disabled={saving || preparing}>
										<Upload size={14} aria-hidden="true" />
										{photoBlob ? "Choose another" : hasPhoto ? "Change photo" : "Upload photo"}
									</button>
									{hasPhoto && !photoBlob && !removePhoto && (
										<button type="button" className="lead-action-secondary profile-edit-remove" onClick={markPhotoForRemoval} disabled={saving || preparing}>
											<Trash2 size={14} aria-hidden="true" />Remove
										</button>
									)}
									{(photoBlob || removePhoto) && (
										<button type="button" className="workspace-link-button" onClick={undoPhoto} disabled={saving}>Undo</button>
									)}
								</div>
							</div>
							<input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={choosePhoto} />
						</div>
						{errors.photo && (
							<p className="zc-field-error profile-edit-photo-error" role="alert">
								<AlertCircle size={13} aria-hidden="true" />
								<span>
									{errors.photo}
									{photoUnavailable && (
										<> <a className="profile-edit-external" href={salesforceProfileUrl(userId)} target="_blank" rel="noreferrer" onClick={refreshWhenBack}>
											Open Salesforce<ExternalLink size={12} aria-hidden="true" />
										</a></>
									)}
								</span>
							</p>
						)}

						{loadError ? (
							<p className="zc-field-error" role="alert"><AlertCircle size={13} aria-hidden="true" />{loadError}</p>
						) : !original ? (
							<p className="profile-edit-loading" role="status"><LoaderCircle size={15} className="lead-spin" aria-hidden="true" />Loading your details…</p>
						) : (
							<div className="zc-form-grid">
								{visibleFields.map(({ apiName, label, type, required }) => {
									const error = errors[apiName];
									const wide = type === "textarea" || apiName === "LinkedIn__c";
									const common = {
										id: `profile-${apiName}`,
										value: values[apiName] ?? "",
										disabled: saving,
										"aria-invalid": Boolean(error),
										"aria-describedby": error ? `profile-${apiName}-error` : undefined,
									};
									return (
										<div key={apiName} className={`zc-field${wide ? " is-wide" : ""}`}>
											<label className="zc-label" htmlFor={`profile-${apiName}`}>
												{label}{required && <span className="zc-required" aria-hidden="true">*</span>}
											</label>
											{type === "textarea" ? (
												<textarea {...common} className="zc-textarea" rows={3} maxLength={1000}
													onChange={(event) => update(apiName, event.target.value)} />
											) : (
												<input {...common} className="zc-input" type={type} maxLength={type === "url" ? 255 : 80}
													aria-required={required || undefined}
													onChange={(event) => update(apiName, event.target.value)} />
											)}
											{error && <p id={`profile-${apiName}-error`} className="zc-field-error"><AlertCircle size={13} aria-hidden="true" />{error}</p>}
										</div>
									);
								})}
							</div>
						)}
						{errors.form && <p className="zc-field-error profile-edit-form-error" role="alert"><AlertCircle size={13} aria-hidden="true" />{errors.form}</p>}
					</div>

					<footer className="lead-action-dialog-footer">
						<button type="button" className="lead-action-secondary" onClick={requestClose} disabled={saving}>Cancel</button>
						<button type="submit" className="lead-action-primary" disabled={saving || !original || !hasChanges}>
							{saving && <LoaderCircle size={14} className="lead-spin" aria-hidden="true" />}
							{saving ? "Saving…" : "Save changes"}
						</button>
					</footer>
				</form>
			</section>
		</div>,
		document.body
	);
}
