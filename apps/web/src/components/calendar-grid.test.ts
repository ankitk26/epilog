// @vitest-environment jsdom
import { mount } from "@ui-sdk/core/testing";
import { beforeEach, expect, test } from "vite-plus/test";
import { calendarGrid } from "./calendar-grid";

declare global {
	var __UI_SDK_STRICT__: boolean | undefined;
}
globalThis.__UI_SDK_STRICT__ = true;

// jsdom has no real pointer capture, and the drag behavior takes it.
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.hasPointerCapture = () => false;

// One cell is enough: a swipe starts wherever the finger pressed and the
// grid tracks the pointer from there.
const markup = '<root><day row="0" col="3" dateKey="20261204">4</day></root>';

let moves: number[];
let ends: Array<-1 | 0 | 1>;

beforeEach(() => {
	moves = [];
	ends = [];
});

const mountGrid = () =>
	mount(
		calendarGrid,
		{
			onSwipeEnd: (direction) => ends.push(direction),
			onSwipeMove: (offsetX) => moves.push(offsetX),
			rows: 1,
		},
		markup,
	);

const cell = (view: ReturnType<typeof mountGrid>) =>
	view.root.querySelector<HTMLElement>("[role='gridcell']")!;

// Drives the pointer by hand in steps, like a real hand crossing the
// drag threshold: press, moves, release, all from the cell.
const swipe = (view: ReturnType<typeof mountGrid>, dx: number, dy = 0) => {
	const target = cell(view);
	const fire = (type: string, x: number, y: number) => {
		const event = new Event(type, { bubbles: true, cancelable: true });
		Object.assign(event, {
			button: 0,
			buttons: type === "pointerup" ? 0 : 1,
			clientX: x,
			clientY: y,
			isPrimary: true,
			pointerId: 1,
			pointerType: "mouse",
		});
		target.dispatchEvent(event);
	};

	fire("pointerdown", 200, 200);
	for (let step = 1; step <= 4; step++) {
		fire("pointermove", 200 + (dx * step) / 4, 200 + (dy * step) / 4);
	}
	fire("pointerup", 200 + dx, 200 + dy);
};

test("a long swipe left settles one month back", () => {
	const view = mountGrid();
	try {
		swipe(view, -120);
		expect(ends).toEqual([-1]);
		expect(moves.at(-1)).toBe(-120);
	} finally {
		view.unmount();
	}
});

test("a long swipe right settles one month forward", () => {
	const view = mountGrid();
	try {
		swipe(view, 120);
		expect(ends).toEqual([1]);
		expect(moves.at(-1)).toBe(120);
	} finally {
		view.unmount();
	}
});

test("a short drag settles nowhere, having reported its pull", () => {
	const view = mountGrid();
	try {
		swipe(view, 20);
		expect(ends).toEqual([0]);
		expect(moves.at(-1)).toBe(20);
	} finally {
		view.unmount();
	}
});

test("a vertical drag belongs to the page's scroll, not the months", () => {
	const view = mountGrid();
	try {
		swipe(view, 0, -120);
		expect(ends).toEqual([0]);
		// The pull it reports is horizontal, so a vertical drag pulls
		// nothing sideways.
		expect(moves.at(-1)).toBe(0);
	} finally {
		view.unmount();
	}
});

test("a plain press stays a click and reports nothing", () => {
	const view = mountGrid();
	let clicks = 0;
	cell(view).addEventListener("click", () => {
		clicks += 1;
	});
	try {
		const target = cell(view);
		target.dispatchEvent(
			Object.assign(new Event("pointerdown", { bubbles: true }), {
				button: 0,
				buttons: 1,
				clientX: 200,
				clientY: 200,
				isPrimary: true,
				pointerId: 1,
				pointerType: "mouse",
			}),
		);
		target.dispatchEvent(
			Object.assign(new Event("pointerup", { bubbles: true }), {
				button: 0,
				buttons: 0,
				clientX: 200,
				clientY: 200,
				isPrimary: true,
				pointerId: 1,
				pointerType: "mouse",
			}),
		);
		target.dispatchEvent(new Event("click", { bubbles: true }));

		expect(ends).toEqual([]);
		expect(moves).toEqual([]);
		expect(clicks).toBe(1);
	} finally {
		view.unmount();
	}
});
