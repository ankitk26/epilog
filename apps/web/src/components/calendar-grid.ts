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
	// The date key whose cell takes focus after the parent switches views.
	initialCell?: GridCell | null;
	// Maps an active cell back to its date key, so the primitive can focus
	// the rendered element even while React is still committing cells.
	dateAt?: (cell: GridCell) => string | null;
	onDayActivate?: (dateKey: string, event?: Event) => void;
	// Navigation ran past the month's edge; the parent switches views and
	// passes the next date back through pendingFocusDate.
	onLeaveMonth?: (direction: 1 | -1, dateKey: string, event?: Event) => void;
	// While the finger drags, the raw horizontal offset from the press,
	// so the view can slide the months along with it.
	onSwipeMove?: (offsetX: number, event: PointerEvent) => void;
	// A swipe settled: -1 one month back, 1 one month forward, 0 spring
	// back where it started. The parent owns the switch and its
	// month-edge guards.
	onSwipeEnd?: (direction: -1 | 0 | 1, event: PointerEvent) => void;
	pendingFocusDate?: string | null;
	rows: number;
};

// Event handlers fire through a shared part context, so every cell carries
// its own coordinates as data attributes and handlers read them from the
// event's element.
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

		// The behavior's own focus lookup can miss while React is still
		// committing cells, so land the focus on the element ourselves.
		// The same date can also sit in a hidden panel's edge days, so
		// only a live cell may take it.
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
				el.focus({ preventScroll: false });
			}
		};

		// One swipe per grid at a time; a press replaces the drag before
		// it, and a running drag ends when the grid unmounts.
		let stopDrag: (() => void) | null = null;
		context.onDestroy(() => stopDrag?.());
		let press: { x: number; y: number } | null = null;
		let swiping = false;
		// Release velocity along x, so a quick flick counts even when it
		// is short.
		const velocity = createVelocityTracker();

		// The swipe reports its raw pull so the view can slide the months
		// with the finger, and settles once the gesture is clearly
		// horizontal and deliberate. Left steps back, right forward.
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
					// A press that never crossed the threshold was a
					// click, not a swipe; nothing settled.
					if (!started) {
						return;
					}
					if (canceled || !start) {
						context.options().onSwipeEnd?.(0, end);
						return;
					}

					const dx = end.clientX - start.x;
					const dy = end.clientY - start.y;
					// A vertical gesture belongs to the page's scroll,
					// never to the months.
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
				// A press anywhere on the grid can grow into a month
				// swipe; the day cells keep their own press handling.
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
				// Keys pressed on an event chip stay the chip's; the grid
				// only navigates from the cell itself, which is the only
				// element here that carries cell data.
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
						// Space steps into the cell's pills; without pills it
						// does nothing.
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
					el.focus({ preventScroll: false });
				}
				return unbind;
			},
		}),
	}),
});

export { calendarGrid };
