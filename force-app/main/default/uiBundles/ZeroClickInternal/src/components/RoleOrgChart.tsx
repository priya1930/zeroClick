import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import "../styles/orgChart.css";

export type RoleUser = { id: string; name: string; title?: string | null };
export type RoleNode = { id: string; name: string; users: RoleUser[]; children: RoleNode[] };

type RoleOrgChartProps = {
	roots: RoleNode[];
	currentUserId: string;
	currentRoleId: string;
};

// Branch colours: each sibling role gets its own, and its connector lines match.
const BRANCH_COLORS = ["#0ea5c6", "#5b4ce0", "#0d9488", "#d97706", "#db2777", "#2563eb"];

function RoleBranch({ node, color, depth, currentUserId, currentRoleId }: Omit<RoleOrgChartProps, "roots"> & {
	node: RoleNode;
	color: string;
	depth: number;
}) {
	return (
		<li className="org-branch" style={{ "--branch": color } as CSSProperties}>
			<div className="org-node">
				<span className={`org-role${node.id === currentRoleId ? " is-yours" : ""}`}>{node.name}</span>
				{node.users.length > 0 && (
					<div className={`org-team${node.users.length > 1 ? " is-group" : ""}`}>
						{node.users.map((user) => (
							<span key={user.id} className={`org-card${user.id === currentUserId ? " is-you" : ""}`} title={user.name}>
								{user.name}
							</span>
						))}
					</div>
				)}
			</div>
			{node.children.length > 0 && (
				<ul className="org-level">
					{node.children.map((child, index) => (
						<RoleBranch key={child.id} node={child} depth={depth + 1}
							color={BRANCH_COLORS[(index + depth + 1) % BRANCH_COLORS.length]}
							currentUserId={currentUserId} currentRoleId={currentRoleId} />
					))}
				</ul>
			)}
		</li>
	);
}

/**
 * Salesforce role hierarchy as a top-down tree: each role label with the names of the people in
 * it, joined by colour-coded connector lines. Wide trees scroll; drag to move around.
 */
export default function RoleOrgChart({ roots, currentUserId, currentRoleId }: RoleOrgChartProps) {
	const viewportRef = useRef<HTMLDivElement>(null);
	const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
	const [dragging, setDragging] = useState(false);

	// Start centred on the top of the tree.
	useLayoutEffect(() => {
		const viewport = viewportRef.current;
		if (viewport) viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
	}, [roots]);

	function startPan(event: PointerEvent<HTMLDivElement>) {
		// Mouse drag only: touch devices scroll natively.
		if (event.pointerType !== "mouse" || event.button !== 0) return;
		const viewport = viewportRef.current;
		if (!viewport) return;
		dragRef.current = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
		viewport.setPointerCapture(event.pointerId);
		setDragging(true);
	}

	function pan(event: PointerEvent<HTMLDivElement>) {
		const start = dragRef.current;
		const viewport = viewportRef.current;
		if (!start || !viewport) return;
		viewport.scrollLeft = start.left - (event.clientX - start.x);
		viewport.scrollTop = start.top - (event.clientY - start.y);
	}

	function endPan() {
		dragRef.current = null;
		setDragging(false);
	}

	return (
		<div
			ref={viewportRef}
			className={`org-chart${dragging ? " is-dragging" : ""}`}
			onPointerDown={startPan}
			onPointerMove={pan}
			onPointerUp={endPan}
			onPointerCancel={endPan}
		>
			<ul className="org-level is-root" aria-label="Salesforce role hierarchy">
				{roots.map((root, index) => (
					<RoleBranch key={root.id} node={root} depth={0}
						color={BRANCH_COLORS[index % BRANCH_COLORS.length]}
						currentUserId={currentUserId} currentRoleId={currentRoleId} />
				))}
			</ul>
		</div>
	);
}
