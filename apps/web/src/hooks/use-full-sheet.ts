import { useEffect, useRef, useState } from "react";

/**
 * Detects when a bottom-sheet dialog's content grows to fill the viewport,
 * so the sheet can drop its corner rounding — a full-screen sheet shouldn't
 * show corner notches against the backdrop. Attach `ref` to an element that
 * stretches to the sheet's full height.
 */
export function useFullSheet(open: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	const [isFull, setIsFull] = useState(false);

	useEffect(() => {
		const element = ref.current;
		if (!open || !element) {
			return;
		}

		const check = () => {
			setIsFull(
				element.getBoundingClientRect().height >=
					window.innerHeight - 2,
			);
		};

		check();
		const observer = new ResizeObserver(check);
		observer.observe(element);
		window.addEventListener("resize", check);

		return () => {
			observer.disconnect();
			window.removeEventListener("resize", check);
		};
	}, [open]);

	return { isFull, ref };
}
