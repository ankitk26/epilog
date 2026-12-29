"use client";

import { useEffect, useRef } from "react";

let hasGuard = false;
let manualClose = false;
let suppressBackOnce = false;
let nextId = 0;
let hasInstalledBackHandler = false;

type CallbackEntry = { id: number; close: () => void };
const callbacks: CallbackEntry[] = [];

function isInputFocused(): boolean {
	const el = document.activeElement;
	if (!(el instanceof HTMLElement)) return false;
	return (
		el.tagName === "INPUT" ||
		el.tagName === "TEXTAREA" ||
		el.isContentEditable ||
		el.getAttribute("role") === "textbox"
	);
}

function blurActiveInput(): void {
	const el = document.activeElement;
	if (el instanceof HTMLElement) el.blur();
}

function addCallback(close: () => void): number {
	const id = ++nextId;
	callbacks.push({ id, close });
	if (callbacks.length === 1) {
		hasGuard = true;
		history.pushState({ ...history.state, __epilogGuard: true }, "");
	}
	return id;
}

function removeCallback(id: number): void {
	const idx = callbacks.findIndex((c) => c.id === id);
	if (idx !== -1) callbacks.splice(idx, 1);

	if (suppressBackOnce) {
		suppressBackOnce = false;
		manualClose = false;
		hasGuard = false;
		callbacks.length = 0;
		return;
	}

	if (callbacks.length === 0 && hasGuard) {
		hasGuard = false;
		manualClose = true;
		history.back();
	}
}

export function skipDialogHistoryBack(): void {
	if (hasGuard) {
		suppressBackOnce = true;
	}
}

function handlePopState(): void {
	if (!manualClose && callbacks.length === 0) {
		hasGuard = false;
		return;
	}

	hasGuard = false;

	if (manualClose) {
		manualClose = false;
		if (callbacks.length > 0) {
			hasGuard = true;
			history.pushState({ __epilogGuard: true }, "");
		}
		return;
	}

	if (isInputFocused()) {
		blurActiveInput();
		if (callbacks.length > 0) {
			hasGuard = true;
			history.pushState({ __epilogGuard: true }, "");
		}
		return;
	}

	const entry = callbacks.pop();
	if (entry) {
		entry.close();
		if (callbacks.length > 0) {
			hasGuard = true;
			history.pushState({ __epilogGuard: true }, "");
		}
	}
}

if (globalThis.window && !hasInstalledBackHandler) {
	globalThis.window.addEventListener("popstate", handlePopState);
	hasInstalledBackHandler = true;
}

export function useDialogHistory(
	open: boolean,
	onClose: () => void,
	_id: string,
) {
	const onCloseRef = useRef(onClose);
	const wasOpenRef = useRef(false);
	const callbackIdRef = useRef<number | null>(null);

	onCloseRef.current = onClose;
	useEffect(() => {
		if (open && !wasOpenRef.current) {
			wasOpenRef.current = true;
			callbackIdRef.current = addCallback(() => {
				if (wasOpenRef.current) {
					wasOpenRef.current = false;
					callbackIdRef.current = null;
					onCloseRef.current();
				}
			});
		} else if (!open && wasOpenRef.current) {
			wasOpenRef.current = false;
			const id = callbackIdRef.current;
			if (id !== null) {
				callbackIdRef.current = null;
				removeCallback(id);
			}
		}

		return () => {
			if (wasOpenRef.current) {
				wasOpenRef.current = false;
				const id = callbackIdRef.current;
				if (id !== null) {
					callbackIdRef.current = null;
					removeCallback(id);
				}
			}
		};
	}, [open]);
}
