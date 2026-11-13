import { useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronsDownUp, ChevronsUpDown, Crosshair, UserRound } from "lucide-react";
import UserAvatar from "./UserAvatar";
import "../styles/orgChart.css";

export type RoleUser = { id: string; name: string; title?: string | null };
export type RoleNode = { id: string; name: string; users: RoleUser[]; children: RoleNode[] };

type RoleOrgChartProps = {
	roots: RoleNode[];
	currentUserId: string;
	currentRoleId: string;
	/** Salesforce photo URLs by user Id (people without one show their initials). */
	photos?: Map<string, string>;
};

// Soft initials backgrounds, picked from the name so a person keeps the same colour.
const INITIALS_COLORS = ["#c7d2fe", "#bae6fd", "#bbf7d0", "#fde68a", "#fbcfe8", "#ddd6fe", "#fed7aa", "#a5f3fc"];

/** Ids of the roles from the top of the tree down to `targetId` (empty when not found). */
function pathTo(roots: RoleNode[], targetId: string): string[] {
	for (const node of roots) {
		if (node.id === targetId) return [node.id];
		const below = pathTo(node.children, targetId);
		if (below.length) return [node.id, ...below];
	}
	return [];
}

/** People in every role below this one. */
function peopleBelow(node: RoleNode): number {
	return node.children.reduce((sum, child) => sum + child.users.length + peopleBelow(child), 0);
}

function allRoleIds(nodes: RoleNode[]): string[] {
	return nodes.flatMap((node) => [node.id, ...allRoleIds(node.children)]);
}

type ItemProps = {
	node: RoleNode;
	currentUserId: string;
	currentRoleId: string;
	photos?: Map<string, string>;
	onPath: Set<string>;
	collapsed: Set<string>;
	toggle: (id: string) => void;
	order: { value: number };
};

function RoleItem(props: ItemProps) {
	const { node, currentUserId, currentRoleId, photos, onPath, collapsed, toggle, order } = props;
	const isPath = onPath.has(node.id);
	const isOpen = !collapsed.has(node.id);
	const reports = peopleBelow(node);
	const hasChildren = node.children.length > 0;
	// One card per person in the role; an empty role still gets one card.
	const people: (RoleUser | null)[] = node.users.length ? node.users : [null];
	const childrenId = `rh-children-${node.id}`;

	return (
		<li className={`rh-item${isPath ? " is-path" : ""}`}>
			<div className={`rh-row${people.length > 1 ? " is-group" : ""}`}>
				<div className="rh-cards">
					{people.map((user) => {
						const isYou = user?.id === currentUserId;
						const delay = order.value++ * 45;
						const color = user ? INITIALS_COLORS[(user.name.charCodeAt(0) || 0) % INITIALS_COLORS.length] : undefined;
						return (
							<div
								key={user?.id ?? "vacant"}
								className={`rh-card${isYou ? " is-you" : ""}${node.id === currentRoleId ? " is-your-role" : ""}${user ? "" : " is-vacant"}`}
								style={{ animationDelay: `${Math.min(delay, 600)}ms` } as CSSProperties}
								data-rh-you={isYou || undefined}
							>
								{user
									? <UserAvatar name={user.name} photoUrl={photos?.get(user.id)} className="rh-avatar" style={{ background: color }} />
									: <span className="rh-avatar is-empty" aria-hidden="true"><UserRound size={18} /></span>}
								<span className="rh-text">
									<span className="rh-role" title={node.name}>{node.name}</span>
									<span className="rh-name" title={user ? `${user.name}${user.title ? ` · ${user.title}` : ""}` : undefined}>
										{user ? user.name : "No one in this role yet"}
									</span>
								</span>
								{isYou && <span className="rh-you">You</span>}
							</div>
						);
					})}
				</div>

				{hasChildren && (
					<button
						type="button"
						className={`rh-count${isOpen ? "" : " is-collapsed"}`}
						aria-expanded={isOpen}
						aria-controls={childrenId}
						aria-label={`${reports} ${reports === 1 ? "person" : "people"} under ${node.name}. ${isOpen ? "Hide" : "Show"} them`}
						title={isOpen ? "Hide this team" : "Show this team"}
						onClick={() => toggle(node.id)}
					>
						{reports}
					</button>
				)}
			</div>

			{hasChildren && isOpen && (
				<ul id={childrenId} className="rh-children">
					{node.children.map((child) => <RoleItem key={child.id} {...props} node={child} />)}
				</ul>
			)}
		</li>
	);
}

/**
 * Salesforce role hierarchy as a vertical tree: one card per person (photo, role, name), each
 * team indented under its manager with curved connectors. The badge on a card counts everyone
 * below that role and collapses or expands the branch. Your card and reporting line are highlighted.
 */
export default function RoleOrgChart({ roots, currentUserId, currentRoleId, photos }: RoleOrgChartProps) {
	const rootRef = useRef<HTMLDivElement>(null);
	const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
	const [finding, setFinding] = useState(false);
	const onPath = useMemo(() => new Set(pathTo(roots, currentRoleId)), [roots, currentRoleId]);
	const branchIds = useMemo(() => {
		const ids: string[] = [];
		const walk = (nodes: RoleNode[]) => nodes.forEach((node) => {
			if (node.children.length) ids.push(node.id);
			walk(node.children);
		});
		walk(roots);
		return ids;
	}, [roots]);
	const totalRoles = useMemo(() => allRoleIds(roots).length, [roots]);
	const totalPeople = useMemo(() => roots.reduce((sum, root) => sum + root.users.length + peopleBelow(root), 0), [roots]);
	const allCollapsed = branchIds.length > 0 && branchIds.every((id) => collapsed.has(id));

	function toggle(id: string) {
		setCollapsed((current) => {
			const next = new Set(current);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}

	// Open every role above you, then scroll your card into view and pulse it.
	function findMe() {
		setCollapsed((current) => {
			const next = new Set(current);
			onPath.forEach((id) => next.delete(id));
			return next;
		});
		window.setTimeout(() => {
			const card = rootRef.current?.querySelector<HTMLElement>("[data-rh-you]");
			card?.scrollIntoView({ block: "center", behavior: "smooth" });
			setFinding(false);
			window.setTimeout(() => setFinding(true), 30);
			window.setTimeout(() => setFinding(false), 2600);
		}, 30);
	}

	// Each render numbers the cards top to bottom for the staggered entrance.
	const order = { value: 0 };

	return (
		<div className={`rh${finding ? " is-finding" : ""}`} ref={rootRef}>
			<div className="rh-toolbar">
				<span className="rh-summary">{totalRoles} role{totalRoles === 1 ? "" : "s"} · {totalPeople} {totalPeople === 1 ? "person" : "people"}</span>
				<div className="rh-actions">
					{onPath.size > 0 && (
						<button type="button" className="rh-tool" onClick={findMe}>
							<Crosshair size={14} aria-hidden="true" />Find me
						</button>
					)}
					{branchIds.length > 0 && (
						<button
							type="button"
							className="rh-tool"
							onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(branchIds))}
						>
							{allCollapsed
								? <><ChevronsUpDown size={14} aria-hidden="true" />Expand all</>
								: <><ChevronsDownUp size={14} aria-hidden="true" />Collapse all</>}
						</button>
					)}
				</div>
			</div>

			<ul className="rh-tree" aria-label="Salesforce role hierarchy">
				{roots.map((root) => (
					<RoleItem
						key={root.id}
						node={root}
						currentUserId={currentUserId}
						currentRoleId={currentRoleId}
						photos={photos}
						onPath={onPath}
						collapsed={collapsed}
						toggle={toggle}
						order={order}
					/>
				))}
			</ul>
		</div>
	);
}
