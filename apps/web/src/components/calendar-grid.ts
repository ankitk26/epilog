import {
	byCell,
	createGridFocus,
	definePrimitive,
	selects,
	type GridCell,
} from "@ui-sdk/core";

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
		const focusActiveElement = () => {
			const cell = grid.active();
			const dateKey = cell
				? (context.options().dateAt?.(cell) ?? null)
				: null;
			if (!dateKey) return;
			const el = document.querySelector<HTMLElement>(
				`[data-date="${dateKey}"]`,
			);
			if (el && document.activeElement !== el) {
				el.focus({ preventScroll: false });
			}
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
		};
	},
	slots: (slot) => ({
		root: slot({
			attrs: () => ({ role: "grid" }),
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
