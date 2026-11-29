import { describe, it } from "@effect/vitest";
import { assertFailure, assertEquals } from "@effect/vitest/utils";
import * as Effect from "effect/Effect";
import refs from "../confect/_generated/refs";
import { EventNotFound, InvalidEventDate } from "../confect/movieEvents.spec";
import { asUser, seedUser, USER_A_AUTH_ID, USER_B_AUTH_ID } from "./helpers";
import * as TestConfect from "./TestConfect";

const movieMedia = {
	name: "Dune",
	image: null,
	releaseYear: 2021,
	creator: "Denis Villeneuve",
	sourceMediaId: "tmdb:438631",
};

describe("movieEvents", () => {
	it.effect("add logs the movie as watched and groups events by date", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			const result = yield* asUserA.mutation(
				refs.public.movieEvents.add,
				{
					media: movieMedia,
					eventDate: "2026-02-03",
				},
			);
			assertEquals(result, "Event added");

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");
			assertEquals(log.status, "watched");
			assertEquals(log.mediaType, "movie");

			const events = yield* asUserA.query(
				refs.public.movieEvents.getAll,
				{},
			);
			assertEquals(events.length, 1);

			const eventGroup = events[0];
			if (!eventGroup) throw new Error("expected one event group");
			const [eventDate, movies] = Object.entries(eventGroup)[0] ?? [];
			assertEquals(eventDate, "20260203");
			const movie = movies?.[0];
			if (!movie) throw new Error("expected one movie");
			assertEquals(movie.name, "Dune");
			assertEquals(movie.releaseYear, 2021);
			assertEquals(movie.type, "movie");
			assertEquals(movie.eventDate, "20260203");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("add normalizes dashed dates and rejects invalid ones", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			const result = yield* asUserA.mutation(
				refs.public.movieEvents.add,
				{
					media: movieMedia,
					eventDate: "20260203",
				},
			);
			assertEquals(result, "Event added");

			const events = yield* asUserA.query(
				refs.public.movieEvents.getAll,
				{},
			);
			const eventGroup = events[0];
			if (!eventGroup) throw new Error("expected one event group");
			const [eventDate] = Object.entries(eventGroup)[0] ?? [];
			assertEquals(eventDate, "20260203");

			const invalid = yield* asUserA
				.mutation(refs.public.movieEvents.add, {
					media: { ...movieMedia, sourceMediaId: "tmdb:other" },
					eventDate: "not-a-date",
				})
				.pipe(Effect.result);
			assertFailure(
				invalid,
				new InvalidEventDate({ eventDate: "not-a-date" }),
			);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("add returns Already added for a duplicate event", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			yield* asUserA.mutation(refs.public.movieEvents.add, {
				media: movieMedia,
				eventDate: "2026-02-03",
			});

			const second = yield* asUserA.mutation(
				refs.public.movieEvents.add,
				{
					media: movieMedia,
					eventDate: "2026-02-03",
				},
			);
			assertEquals(second, "Already added");

			const events = yield* asUserA.query(
				refs.public.movieEvents.getAll,
				{},
			);
			const eventGroup = events[0];
			if (!eventGroup) throw new Error("expected one event group");
			assertEquals(Object.values(eventGroup)[0]?.length, 1);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect(
		"updateEventDate reports no changes, conflicts, and updates",
		() =>
			Effect.gen(function* () {
				const c = yield* TestConfect.TestConfect;
				yield* seedUser(c, USER_A_AUTH_ID);

				const asUserA = asUser(c, USER_A_AUTH_ID);

				yield* asUserA.mutation(refs.public.movieEvents.add, {
					media: movieMedia,
					eventDate: "2026-02-03",
				});
				yield* asUserA.mutation(refs.public.movieEvents.add, {
					media: movieMedia,
					eventDate: "2026-03-01",
				});

				const events = yield* asUserA.query(
					refs.public.movieEvents.getAll,
					{},
				);
				const allEvents = events.flatMap(
					(group) => Object.values(group)[0] ?? [],
				);
				assertEquals(allEvents.length, 2);
				const firstMovie = allEvents.find(
					(movie) => movie.eventDate === "20260203",
				);
				if (!firstMovie) throw new Error("expected the 20260203 event");

				const noChanges = yield* asUserA.mutation(
					refs.public.movieEvents.updateEventDate,
					{
						movieEventId: firstMovie.movieEventId,
						eventDate: "2026-02-03",
					},
				);
				assertEquals(noChanges, "No changes");

				const conflict = yield* asUserA.mutation(
					refs.public.movieEvents.updateEventDate,
					{
						movieEventId: firstMovie.movieEventId,
						eventDate: "2026-03-01",
					},
				);
				assertEquals(conflict, "Already added");

				const updated = yield* asUserA.mutation(
					refs.public.movieEvents.updateEventDate,
					{
						movieEventId: firstMovie.movieEventId,
						eventDate: "2026-05-10",
					},
				);
				assertEquals(updated, "Event date updated");

				const eventsAfter = yield* asUserA.query(
					refs.public.movieEvents.getAll,
					{},
				);
				const dates = eventsAfter
					.flatMap((group) => Object.entries(group)[0]?.[0] ?? [])
					.sort();
				assertEquals(dates, ["20260301", "20260510"]);
				// both events belong to the same movie
				const movies = eventsAfter.flatMap(
					(group) => Object.values(group)[0] ?? [],
				);
				assertEquals(
					movies.every((movie) => movie.name === "Dune"),
					true,
				);
			}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("remove deletes the event", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			yield* asUserA.mutation(refs.public.movieEvents.add, {
				media: movieMedia,
				eventDate: "2026-02-03",
			});

			const events = yield* asUserA.query(
				refs.public.movieEvents.getAll,
				{},
			);
			const eventGroup = events[0];
			if (!eventGroup) throw new Error("expected one event group");
			const movie = Object.values(eventGroup)[0]?.[0];
			if (!movie) throw new Error("expected one movie");

			const result = yield* asUserA.mutation(
				refs.public.movieEvents.remove,
				{
					movieEventId: movie.movieEventId,
				},
			);
			assertEquals(result, "Event deleted");

			const eventsAfter = yield* asUserA.query(
				refs.public.movieEvents.getAll,
				{},
			);
			assertEquals(eventsAfter.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("event mutations fail for another user's event", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.movieEvents.add, {
				media: movieMedia,
				eventDate: "2026-02-03",
			});

			const events = yield* asUserA.query(
				refs.public.movieEvents.getAll,
				{},
			);
			const eventGroup = events[0];
			if (!eventGroup) throw new Error("expected one event group");
			const movie = Object.values(eventGroup)[0]?.[0];
			if (!movie) throw new Error("expected one movie");

			const removeResult = yield* asUserB
				.mutation(refs.public.movieEvents.remove, {
					movieEventId: movie.movieEventId,
				})
				.pipe(Effect.result);
			assertFailure(removeResult, new EventNotFound());

			const updateResult = yield* asUserB
				.mutation(refs.public.movieEvents.updateEventDate, {
					movieEventId: movie.movieEventId,
					eventDate: "2026-04-01",
				})
				.pipe(Effect.result);
			assertFailure(updateResult, new EventNotFound());
		}).pipe(Effect.provide(TestConfect.layer)),
	);
});
