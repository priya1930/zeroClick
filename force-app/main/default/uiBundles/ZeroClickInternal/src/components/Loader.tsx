import { useEffect, useRef } from "react";
import { createScope, createTimeline, stagger } from "animejs";
import "../styles/loader.css";

type LoaderSize = "sm" | "md" | "lg";

type LoaderProps = {
	/** Read by screen readers and shown under the circles (hidden with `hideLabel`). */
	label?: string;
	hideLabel?: boolean;
	size?: LoaderSize;
	className?: string;
};

const CIRCLE_COUNT = 5;
// How far each circle travels from its resting point, per size.
const TRAVEL: Record<LoaderSize, number> = { sm: 8, md: 14, lg: 22 };

/**
 * Loading indicator animated with anime.js: a row of circles moving in a staggered wave.
 * In portrait orientation the circles stack and move sideways instead (anime.js media query).
 */
export default function Loader({ label = "Loading…", hideLabel = false, size = "md", className }: LoaderProps) {
	const root = useRef<HTMLDivElement>(null);

	useEffect(() => {
		// People who ask for reduced motion get the circles without the animation.
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
		const travel = TRAVEL[size];
		const scope = createScope({
			root,
			mediaQueries: {
				portrait: "(orientation: portrait)",
			},
		}).add((self) => {
			const isPortrait = self?.matches.portrait ?? false;
			createTimeline({ loop: true }).add(".zc-loader-circle", {
				y: isPortrait ? 0 : [-travel, travel, -travel],
				x: isPortrait ? [-travel, travel, -travel] : 0,
				duration: 1200,
				ease: "inOutSine",
			}, stagger(100));
		});
		return () => scope.revert();
	}, [size]);

	return (
		<div ref={root} className={`zc-loader is-${size}${className ? ` ${className}` : ""}`} role="status" aria-live="polite">
			<div className="zc-loader-track" aria-hidden="true">
				{Array.from({ length: CIRCLE_COUNT }, (_, index) => (
					<span key={index} className="zc-loader-circle" />
				))}
			</div>
			<span className={hideLabel ? "zc-loader-label is-hidden" : "zc-loader-label"}>{label}</span>
		</div>
	);
}
