import { Input } from "@/components/input";
import { Progress } from "@/components/progress";

export type TvSeason = {
	seasonNumber: number;
	episodeCount: number;
};

type Props = {
	onChange: (seasonIndex: number, episodesWatched: number) => void;
	seasons: TvSeason[];
	// Episodes watched per season, aligned with the seasons array order
	// (index i = the i-th row). A missing slot (older or shorter saved
	// data) reads as zero.
	watched: readonly number[];
};

/**
 * The season-by-season watch-progress list: one row per season with its
 * episode count, a progress bar, and an editable "episodes watched"
 * input — the tv analogue of the book reading-progress fields.
 */
export default function TvSeasonProgress({
	onChange,
	seasons,
	watched,
}: Props) {
	const totalEpisodes = seasons.reduce(
		(sum, season) => sum + season.episodeCount,
		0,
	);
	const totalWatched = seasons.reduce(
		(sum, _season, index) => sum + (watched[index] ?? 0),
		0,
	);
	const totalPercent =
		totalEpisodes > 0
			? Math.min(100, Math.round((totalWatched / totalEpisodes) * 100))
			: 0;

	return (
		<div className="space-y-3">
			<h3 className="display-serif text-lg text-foreground">
				Season progress
			</h3>

			<ol className="flex flex-col gap-2">
				{seasons.map((season, index) => {
					const episodesWatched = watched[index] ?? 0;
					const percent =
						season.episodeCount > 0
							? Math.min(
									100,
									Math.round(
										(episodesWatched /
											season.episodeCount) *
											100,
									),
								)
							: 0;

					return (
						<li
							className="flex items-center gap-3"
							key={season.seasonNumber}
						>
							<div className="w-24 shrink-0">
								<p className="label-mono text-foreground">
									Season {season.seasonNumber}
								</p>
								<p className="meta-mono text-muted-foreground">
									{season.episodeCount}{" "}
									{season.episodeCount === 1
										? "episode"
										: "episodes"}
								</p>
							</div>

							<Progress
								aria-label={`Season ${season.seasonNumber} progress ${percent}%`}
								className="min-w-0 flex-1"
								value={percent}
							/>

							<Input
								aria-label={`Episodes watched in season ${season.seasonNumber}`}
								className="w-14 shrink-0 bg-input/40 px-2 text-center text-sm tabular-nums"
								inputMode="numeric"
								onChange={(event) =>
									onChange(
										index,
										parseEpisodeValue(
											event.target.value,
											season.episodeCount,
										),
									)
								}
								onFocus={(event) =>
									event.currentTarget.select()
								}
								placeholder="0"
								type="text"
								value={String(episodesWatched)}
							/>
						</li>
					);
				})}
			</ol>

			<div className="flex w-full items-center gap-2">
				<Progress
					aria-label={`Total progress ${totalPercent}%`}
					className="min-w-0 flex-1"
					value={totalPercent}
				/>
				<span className="meta-mono flex shrink-0 items-center gap-2 tabular-nums">
					<span>
						{totalWatched}/{totalEpisodes}
					</span>
					<span>{totalPercent}%</span>
				</span>
			</div>
		</div>
	);
}

function parseEpisodeValue(value: string, episodeCount: number): number {
	const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
	if (digits === "") return 0;
	return Math.min(episodeCount, Math.max(0, parseInt(digits, 10)));
}
