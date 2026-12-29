import {
	bindDrag,
	byCell,
	createGridFocus,
	definePrimitive,
	dragThreshold,
	selects,
	type GridCell,
} from "@ui-sdk/core";
import { createVelocityTracker } from "@ui-sdk/core/gesture";

export type CalendarGridOptions = {
	initialCell?: GridCell | null;
	dateAt?: (cell: GridCell) => string | null;
	onDayActivate?: (dateKey: string, event?: Event) => void;
	onLeaveMonth?: (direction: 1 | -1, dateKey: string, event?: Event) => void;
	onSwipeMove?: (offsetX: number, event: PointerEvent) => void;
	onSwipeEnd?: (direction: -1 | 0 | 1, event: PointerEvent) => void;
	pendingFocusDate?: string | null;
	rows: number;
};

const cellOf = (
	target: EventTarget | null,
): (GridCell & { dateKey: string }) | null => {
	if (!(target instanceof HTMLElement)) return null;
	const row = Number(target.dataset.row);
	const col = Number(target.dataset.col);
	const dateKey = target.dataset.date;
	if (Number.isNaN(row) || Number.isNaN(col) || !dateKey) return null;
	return { row, col, dateKey };
};

const calendarGrid = definePrimitive({
	name: "calendar-grid",
	options: {
		dateAt: "callback",
		initialCell: "value",
		onDayActivate: "callback",
		onLeaveMonth: "callback",
		onSwipeEnd: "callback",
		onSwipeMove: "callback",
		pendingFocusDate: "value",
		rows: "number",
	},
	state: (options: CalendarGridOptions) => ({
		// SAFETY: the cells are undefined until the view binds one, so the
		// active cell starts empty for both the grid and the pending date.
		active: options.initialCell ?? (null as GridCell | null),
		// SAFETY: an absent pending date means no cell awaits focus after a
		// month switch, so the string holds the key or stays null.
		pendingFocusDate: options.pendingFocusDate ?? (null as string | null),
	}),
	api: (context) => {
		const grid = createGridFocus(context, {
			key: "active",
			rows: () => context.options().rows,
			cols: () => 7,
		});

		const focusActiveElement = () => {
			const cell = grid.active();
			const dateKey = cell
				? (context.options().dateAt?.(cell) ?? null)
				: null;
			if (!dateKey) return;
			const el = Array.from(
				document.querySelectorAll<HTMLElement>(
					`[data-date="${dateKey}"]`,
				),
			).find((candidate) => !candidate.closest("[inert]"));
			if (el && document.activeElement !== el) {
				el.focus({ preventScroll: true });
			}
		};

		let stopDrag: (() => void) | null = null;
		context.onDestroy(() => stopDrag?.());
		let press: { x: number; y: number } | null = null;
		let swiping = false;
		const velocity = createVelocityTracker();

		const swipeDown = (event: PointerEvent, el: HTMLElement) => {
			press = { x: event.clientX, y: event.clientY };
			velocity.reset();
			stopDrag?.();
			stopDrag = bindDrag(el, event, {
				threshold: dragThreshold,
				cancelOnEscape: true,
				onStart: () => {
					swiping = true;
				},
				onMove: ({ x, event: move }) => {
					if (!press) {
						return;
					}

					velocity.add(move.timeStamp, x);
					context.options().onSwipeMove?.(x - press.x, move);
				},
				onEnd: (end, canceled) => {
					const started = swiping;
					swiping = false;
					const start = press;
					press = null;
					if (!started) {
						return;
					}
					if (canceled || !start) {
						context.options().onSwipeEnd?.(0, end);
						return;
					}

					const dx = end.clientX - start.x;
					const dy = end.clientY - start.y;
					if (Math.abs(dx) <= Math.abs(dy)) {
						context.options().onSwipeEnd?.(0, end);
						return;
					}

					const reach = Math.max(48, el.clientWidth * 0.12);
					const flick =
						Math.abs(dx) >= 24 &&
						Math.abs(velocity.velocity(end.timeStamp)) >= 0.5;
					if (Math.abs(dx) < reach && !flick) {
						context.options().onSwipeEnd?.(0, end);
						return;
					}

					context.options().onSwipeEnd?.(dx < 0 ? -1 : 1, end);
				},
			});
		};

		return {
			grid,
			rows: () => context.options().rows,
			activate(dateKey: string, event?: Event) {
				context.options().onDayActivate?.(dateKey, event);
			},
			jump(direction: 1 | -1, dateKey: string, event?: Event) {
				context.options().onLeaveMonth?.(direction, dateKey, event);
			},
			focusActiveElement,
			swipeDown,
		};
	},
	slots: (slot) => ({
		root: slot({
			attrs: () => ({ role: "grid" }),
			on: {
				pointerdown: (event, { el, api }) => {
					if (el) {
						api.swipeDown(event, el);
					}
				},
			},
		}),
		row: slot({
			attrs: () => ({ role: "row" }),
		}),
		day: slot<{ col: number; dateKey: string; row: number }>({
			props: { col: "number", dateKey: "string", row: "number" },
			selects: selects({ active: byCell }),
			attrs: (state, part) => ({
				role: "gridcell",
				tabindex: part.api.grid.tabIndex(state, part.props),
				"data-row": String(part.props.row),
				"data-col": String(part.props.col),
				"data-date": part.props.dateKey,
			}),
			on: {
				keydown: (event, part) => {
					const cell = cellOf(event.target);
					if (!cell) {
						return;
					}

					const { api } = part;
					if (event.key === "Enter") {
						event.preventDefault();
						api.activate(cell.dateKey, event);
						return;
					}

					if (event.key === " ") {
						// SAFETY: the cell is the keydown target, so it is an
						// element and the pills live inside it.
						const cellEl = event.target as HTMLElement;
						const pill =
							cellEl.querySelector<HTMLElement>(
								"[data-day-pill]",
							);
						event.preventDefault();
						pill?.focus();
						return;
					}

					if (
						event.key === "ArrowRight" &&
						cell.row === api.rows() - 1 &&
						cell.col === 6
					) {
						event.preventDefault();
						api.jump(1, cell.dateKey, event);
						return;
					}

					if (
						event.key === "ArrowLeft" &&
						cell.row === 0 &&
						cell.col === 0
					) {
						event.preventDefault();
						api.jump(-1, cell.dateKey, event);
						return;
					}

					api.grid.keydown(event);
					api.focusActiveElement();
				},
				pointerdown: (event, part) => {
					const cell = cellOf(event.target);
					if (!cell) return;
					part.api.grid.focus(cell, {
						reason: "item-press",
						event,
					});
				},
			},
			bind: (el, part) => {
				const cell = cellOf(el);
				const unbind = cell ? part.api.grid.bind(el, cell) : undefined;
				const { pendingFocusDate } = part.store.get();
				if (cell && pendingFocusDate === cell.dateKey) {
					part.store.set({
						pendingFocusDate: null,
						active: { row: cell.row, col: cell.col },
					});
					el.focus({ preventScroll: true });
				}
				return unbind;
			},
		}),
	}),
});

export { calendarGrid };
