import * as Effect from "effect/Effect";
import type { MediaDoc } from "../_generated/docs";
import type { DatabaseReader, DatabaseWriter } from "../_generated/services";

type Reader = typeof DatabaseReader.Service;
type Writer = typeof DatabaseWriter.Service;

export const mediaSnapshotFields = (media: MediaDoc) => ({
	mediaName: media.name,
	mediaImage: media.image,
	mediaReleaseYear: media.releaseYear,
	mediaCreator: media.creator,
	mediaType: media.type,
	mediaSourceMediaId: media.sourceMediaId,
});

export const refreshMediaSnapshots = (
	reader: Reader,
	writer: Writer,
	media: MediaDoc,
) =>
	Effect.gen(function* () {
		const affectedLogs = yield* reader
			.table("logs")
			.index("by_media_and_status", (q) => q.eq("dbMediaId", media._id))
			.collect()
			.pipe(Effect.orDie);

		const fields = mediaSnapshotFields(media);

		yield* Effect.forEach(
			affectedLogs,
			(log) =>
				writer.table("logs").patch(log._id, fields).pipe(Effect.orDie),
			{ concurrency: "unbounded" },
		);
	});
