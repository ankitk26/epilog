import type { MediaType } from "@/types";

export function creatorPhrasePrefix(type: MediaType): string | null {
	if (type === "tv") {
		return "Streaming on";
	}

	return null;
}

export function creatorPhrase(type: MediaType, creator: string): string {
	const prefix = creatorPhrasePrefix(type);
	return prefix ? `${prefix} ${creator}` : creator;
}
