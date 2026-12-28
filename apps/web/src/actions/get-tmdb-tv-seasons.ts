import { betterFetch } from "@better-fetch/fetch";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import z from "zod";
import type { TvSeason } from "@/components/tv-season-progress";
import {
	providerFetch,
	ProviderUnavailable,
	runProviderOrElse,
} from "@/lib/provider-fetch";

const tmdbTvSeasonsOutput = z.object({
	seasons: z
		.array(
			z.object({
				season_number: z.number(),
				episode_count: z.number(),
			}),
		)
		.default([]),
});

export type TvSeasonsAPIOutput = {
	seasons: TvSeason[];
};

function extractTmdbId(sourceMediaId: string): string | null {
	const parts = sourceMediaId.split(":");
	const last = parts.at(-1);
	return last ?? null;
}

function fetchTvSeasons(sourceMediaId: string) {
	const tmdbId = extractTmdbId(sourceMediaId);
	if (!tmdbId) {
		return Effect.succeed<TvSeasonsAPIOutput | null>(null);
	}

	const TMDB_TOKEN = process.env.TMDB_TOKEN;

	if (!TMDB_TOKEN) {
		return Effect.fail(
			new ProviderUnavailable({
				provider: "tmdb",
				detail: "TMDB_TOKEN is not set",
			}),
		).pipe(Effect.as<TvSeasonsAPIOutput | null>(null));
	}

	return providerFetch("tmdb", () =>
		betterFetch(`https://api.themoviedb.org/3/tv/${tmdbId}`, {
			method: "GET",
			headers: {
				authorization: `Bearer ${TMDB_TOKEN}`,
			},
			output: tmdbTvSeasonsOutput,
		}),
	).pipe(
		Effect.map((data) => ({
			seasons: data.seasons
				// Season 0 holds specials and empty seasons carry no
				// episodes; neither belongs in a watch-progress list.
				.filter(
					(season) =>
						season.season_number >= 1 && season.episode_count > 0,
				)
				.sort((a, b) => a.season_number - b.season_number)
				.map((season) => ({
					seasonNumber: season.season_number,
					episodeCount: season.episode_count,
				})),
		})),
	);
}

export const getTmdbTvSeasons = createServerFn({ method: "GET" })
	.validator(
		z.object({
			sourceMediaId: z.string(),
		}),
	)
	.handler(async ({ data }) => {
		// Season data is optional decoration: any provider failure logs
		// and degrades to null rather than failing the dialog that wants it.
		return runProviderOrElse(fetchTvSeasons(data.sourceMediaId), null);
	});
