export const getLocalDateKey = (date = new Date()) =>
	`${date.getFullYear().toString().padStart(4, "0")}${(date.getMonth() + 1)
		.toString()
		.padStart(2, "0")}${date.getDate().toString().padStart(2, "0")}`;
