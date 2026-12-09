// The client's local date in the backend's YYYYMMDD key shape. The
// reading log stores days, so the browser's own calendar — not the
// server's UTC clock — decides which day an entry belongs to.
export const getLocalDateKey = (date = new Date()) =>
	`${date.getFullYear().toString().padStart(4, "0")}${(date.getMonth() + 1)
		.toString()
		.padStart(2, "0")}${date.getDate().toString().padStart(2, "0")}`;
