import { createRovingFocus, definePrimitive } from "@ui-sdk/core";

// The event pills inside one day cell: Space on the cell steps in, Up and
// Down cycle through the pills, Escape back to the cell. The pills stay out
// of the Tab order; Enter and Space keep the pill button's own activation.
const dayPills = definePrimitive({
	name: "day-pills",
	options: {},
	state: () => ({
		// SAFETY: no pill is focused before the group renders, so the stop
		// starts empty and the first pill claims it.
		focused: null as string | null,
	}),
	api: (context) => ({
		roving: createRovingFocus(context, {
			slot: "pill",
			key: "focused",
			orientation: () => "vertical",
			loop: () => true,
		}),
	}),
	slots: (slot) => ({
		root: slot({
			attrs: () => ({
				role: "toolbar",
				"aria-orientation": "vertical",
			}),
		}),
		pill: slot<{ pillKey: string }>({
			props: { pillKey: "string" },
			attrs: (state, part) => ({
				type: "button",
				tabindex: "-1",
				"data-day-pill": "",
				"data-pill-key": part.props.pillKey,
			}),
			on: {
				keydown: (event, part) => {
					// Only the pill itself carries pill data; every other key
					// (Enter and Space included) keeps the button's activation.
					const target = event.target;
					if (!(target instanceof HTMLElement)) return;
					const isPill = "dayPill" in target.dataset;
					if (!isPill) return;

					if (event.key === "Escape") {
						event.preventDefault();
						target.closest<HTMLElement>("[data-date]")?.focus();
						return;
					}

					if (event.key === "ArrowUp" || event.key === "ArrowDown") {
						// The registry keys pills by their own data, so the
						// element always identifies itself.
						const key = target.dataset.pillKey ?? "";
						part.api.roving.bind(target, { key, props: key });
						part.api.roving.keydown(event, target);
					}
				},
			},
			bind: (el, part) => {
				const key = el.dataset.pillKey ?? "";
				return part.api.roving.bind(el, { key, props: key });
			},
		}),
	}),
});

export { dayPills };
