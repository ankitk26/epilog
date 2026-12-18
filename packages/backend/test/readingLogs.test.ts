import { describe, it } from "@effect/vitest";
import { assertFailure, assertEquals } from "@effect/vitest/utils";
import * as Effect from "effect/Effect";
import refs from "../confect/_generated/refs";
import { NotSignedIn } from "../confect/middleware/RequireUser.spec";
import {
	InvalidSessionDate,
	SessionNotFound,
} from "../confect/readingLogs.spec";
import { asUser, seedUser, USER_A_AUTH_ID, USER_B_AUTH_ID } from "./helpers";
import * as TestConfect from "./TestConfect";

const bookMedia = {
	name: "The Hobbit",
	releaseYear: 1937,
	sourceMediaId: "openlibrary:OL123",
	type: "book" as const,
};

// The UTC day key recordReadingSession writes today, in YYYYMMDD shape.
const todayKey = () => {
	const now = new Date();
	return `${now.getUTCFullYear().toString().padStart(4, "0")}${(
		now.getUTCMonth() + 1
	)
		.toString()
		.padStart(2, "0")}${now.getUTCDate().toString().padStart(2, "0")}`;
};

describe("readingLogs", () => {
	it.effect("fails with NotSignedIn without an identity", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;

			const result = yield* c
				.query(refs.public.readingLogs.getAll, {})
				.pipe(Effect.result);

			assertFailure(result, new NotSignedIn());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("update records a session for the page delta", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 50,
			});

			// Nothing recorded by add itself: only progress jumps log sessions.
			let groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 0);

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 80,
			});

			groups = yield* asUserA.query(refs.public.readingLogs.getAll, {});
			assertEquals(groups.length, 1);

			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");

			assertEquals(entries.length, 1);
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 30);
			assertEquals(entry.name, "The Hobbit");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("same-day updates accumulate into one session", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 20,
			});
			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 35,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");

			// 20 then a jump to 35: the deltas sum, never the totals.
			assertEquals(entries.length, 1);
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 35);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("shrinking pages read records nothing", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 100,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 40,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 0);

			// The correction lands on the seed: the dialog shows the smaller
			// position while the calendar stays empty.
			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			const logAfter = logsAfter[0];
			if (!logAfter) throw new Error("expected one log");
			assertEquals(logAfter.pagesRead, 40);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("finishing a book records the remaining pages", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 100,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.updateStatus, {
				logId: log._id,
				status: "finished",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 200);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("remove clears the book's sessions", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 25,
			});

			let groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 1);

			yield* asUserA.mutation(refs.public.logs.remove, {
				logId: log._id,
			});

			groups = yield* asUserA.query(refs.public.readingLogs.getAll, {});
			assertEquals(groups.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("getAll resolves the log's custom cover", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 10,
			});
			yield* asUserA.mutation(refs.public.logs.updateCover, {
				logId: log._id,
				customImage: "https://example.com/favorite-cover.jpg",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.image, "https://example.com/favorite-cover.jpg");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updatePages edits the pages of a session", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 25,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");

			const result = yield* asUserA.mutation(
				refs.public.readingLogs.updatePages,
				{ readingLogId: entry.readingLogId, pagesRead: 40 },
			);
			assertEquals(result, "Pages updated");

			const groupsAfter = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroupAfter = groupsAfter[0];
			if (!dayGroupAfter) throw new Error("expected one day group");
			const entriesAfter = dayGroupAfter[todayKey()];
			if (!entriesAfter) throw new Error("expected today's session");
			const entryAfter = entriesAfter[0];
			if (!entryAfter) throw new Error("expected one entry");
			assertEquals(entryAfter.pages, 40);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updatePages removes a session at position zero", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 25,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");

			yield* asUserA.mutation(refs.public.readingLogs.updatePages, {
				readingLogId: entry.readingLogId,
				pagesRead: 0,
			});

			// A zeroed position is erased rather than lingering at 0:
			// nothing was read that day after all.
			const groupsAfter = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groupsAfter.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updatePages fails for another user's session", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 25,
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup[todayKey()];
			if (!entries) throw new Error("expected today's session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");

			const result = yield* asUserB
				.mutation(refs.public.readingLogs.updatePages, {
					readingLogId: entry.readingLogId,
					pagesRead: 40,
				})
				.pipe(Effect.result);

			assertFailure(result, new SessionNotFound());
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession backfills a forgotten day", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 20,
					localToday: "20261231",
				},
			);
			assertEquals(result, "Session added");

			// The same book and day again: the day takes the new position.
			const update = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 50,
					localToday: "20261231",
				},
			);
			assertEquals(update, "Session updated");

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup["20261105"];
			if (!entries) throw new Error("expected the backfilled session");
			assertEquals(entries.length, 1);
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 50);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession allows sessions beyond the book's total", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 400,
				localToday: "20261231",
			});

			// Rereading counts: an edit can pass the total too.
			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const dayGroup = groups[0];
			if (!dayGroup) throw new Error("expected one day group");
			const entries = dayGroup["20261105"];
			if (!entries) throw new Error("expected the backfilled session");
			const entry = entries[0];
			if (!entry) throw new Error("expected one entry");
			assertEquals(entry.pages, 400);

			yield* asUserA.mutation(refs.public.readingLogs.updatePages, {
				readingLogId: entry.readingLogId,
				pagesRead: 450,
			});

			const afterGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const afterDayGroup = afterGroups[0];
			if (!afterDayGroup) throw new Error("expected one day group");
			const afterEntries = afterDayGroup["20261105"];
			if (!afterEntries) throw new Error("expected the session");
			const afterEntry = afterEntries[0];
			if (!afterEntry) throw new Error("expected one entry");
			assertEquals(afterEntry.pages, 450);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession allows finished books for past days only", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.updateStatus, {
				logId: log._id,
				status: "finished",
			});

			// Past day with a local date: the backfill lands, and the book
			// stays finished.
			const past = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 20,
					localToday: "20261231",
				},
			);
			assertEquals(past, "Session added");

			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			const logAfter = logsAfter[0];
			if (!logAfter) throw new Error("expected one log");
			assertEquals(logAfter.status, "finished");

			// Today or later: rejected.
			const today = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261231",
					pagesRead: 20,
					localToday: "20261231",
				},
			);
			assertEquals(today, "Book finished");

			// Past day without a local date: nothing is allowed.
			const withoutDate = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261106",
					pagesRead: 20,
				},
			);
			assertEquals(withoutDate, "Book finished");

			const future = yield* asUserA
				.mutation(refs.public.readingLogs.addSession, {
					dbMediaId: log.dbMediaId,
					eventDate: "20991231",
					pagesRead: 20,
					localToday: "20261231",
				})
				.pipe(Effect.result);

			assertFailure(
				future,
				new InvalidSessionDate({ eventDate: "20991231" }),
			);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession syncs the log's pagesRead with the session sum", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			// Two days backfilled: pages read so far becomes the sum.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 20,
				localToday: "20261231",
			});
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261106",
				pagesRead: 46,
				localToday: "20261231",
			});

			const afterAdd = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = afterAdd[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 46);

			// Rewriting a day replaces its pages, not adds to them.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261106",
				pagesRead: 30,
				localToday: "20261231",
			});

			const afterUpdate = yield* asUserA.query(refs.public.logs.all, {});
			const updatedLog = afterUpdate[0];
			if (!updatedLog) throw new Error("expected one log");
			assertEquals(updatedLog.pagesRead, 30);

			// Zeroing a day removes its session and drops the sum.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261106",
				pagesRead: 20,
				localToday: "20261231",
			});

			const afterZero = yield* asUserA.query(refs.public.logs.all, {});
			const zeroLog = afterZero[0];
			if (!zeroLog) throw new Error("expected one log");
			assertEquals(zeroLog.pagesRead, 20);

			// The sum never runs past the page count.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pagesRead: 500,
				localToday: "20261231",
			});

			const afterClamp = yield* asUserA.query(refs.public.logs.all, {});
			const clampedLog = afterClamp[0];
			if (!clampedLog) throw new Error("expected one log");
			assertEquals(clampedLog.pagesRead, 300);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession keeps a dialog-seeded pagesRead intact", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);

			// The dialog seeds "50 pages already read" without a session.
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
				pagesRead: 50,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 70,
				localToday: "20261231",
			});

			const after = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = after[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 70);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession derives a day's pages from the position", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			// Day one: the user was at 50 pages by then.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 50,
				localToday: "20261231",
			});

			// Day three: up to page 120, so the day itself read 70.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pagesRead: 120,
				localToday: "20261231",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 2);

			const firstDay = groups.find((group) => "20261105" in group);
			if (!firstDay) throw new Error("expected the first day");
			const firstEntry = firstDay["20261105"]?.[0];
			if (!firstEntry) throw new Error("expected the first entry");
			assertEquals(firstEntry.pages, 50);
			assertEquals(firstEntry.pagesRead, 50);

			const thirdDay = groups.find((group) => "20261107" in group);
			if (!thirdDay) throw new Error("expected the third day");
			const thirdEntry = thirdDay["20261107"]?.[0];
			if (!thirdEntry) throw new Error("expected the third entry");
			assertEquals(thirdEntry.pages, 70);
			assertEquals(thirdEntry.pagesRead, 120);

			// The dialog's total is the last position.
			const after = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = after[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 120);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession rejects a position behind earlier days", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 50,
				localToday: "20261231",
			});

			// The user claims less by day three than day one already shows.
			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261107",
					pagesRead: 40,
					localToday: "20261231",
				},
			);
			assertEquals(result, "Position too low");

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 1);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession rejects a position past a later day", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pagesRead: 120,
				localToday: "20261231",
			});

			// Backfilling day two past day three's position contradicts it.
			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 130,
					localToday: "20261231",
				},
			);
			assertEquals(result, "Position too high");

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 1);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("a mid-history backfill keeps the later day's position", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 50,
				localToday: "20261231",
			});
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261109",
				pagesRead: 120,
				localToday: "20261231",
			});

			// Day seven slots in at 90: the later day's position stands, and
			// its own pages shrink to match.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pagesRead: 90,
				localToday: "20261231",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 3);

			const lastDay = groups.find((group) => "20261109" in group);
			if (!lastDay) throw new Error("expected the last day");
			const lastEntry = lastDay["20261109"]?.[0];
			if (!lastEntry) throw new Error("expected the last entry");
			assertEquals(lastEntry.pages, 30);

			// The total stays at the last asserted position.
			const after = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = after[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 120);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("updatePages edits a day by its position", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 50,
				localToday: "20261231",
			});
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pagesRead: 120,
				localToday: "20261231",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const thirdDay = groups.find((group) => "20261107" in group);
			const thirdEntry = thirdDay?.["20261107"]?.[0];
			if (!thirdEntry) throw new Error("expected the third entry");

			// Twenty more pages that night: the position moves to 140 and
			// the day shows 90.
			const result = yield* asUserA.mutation(
				refs.public.readingLogs.updatePages,
				{ readingLogId: thirdEntry.readingLogId, pagesRead: 140 },
			);
			assertEquals(result, "Pages updated");

			const afterGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const afterDay = afterGroups.find((group) => "20261107" in group);
			const afterEntry = afterDay?.["20261107"]?.[0];
			if (!afterEntry) throw new Error("expected the day's entry");
			assertEquals(afterEntry.pages, 90);

			const after = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = after[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 140);

			// Back to the day's starting position: the day empties out.
			const removed = yield* asUserA.mutation(
				refs.public.readingLogs.updatePages,
				{ readingLogId: thirdEntry.readingLogId, pagesRead: 50 },
			);
			assertEquals(removed, "Session removed");

			const emptyGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(emptyGroups.length, 1);

			// Re-adding the day, then zeroing the position clears it again.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pagesRead: 120,
				localToday: "20261231",
			});
			const zeroedGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const zeroedDay = zeroedGroups.find((group) => "20261107" in group);
			const zeroedEntry = zeroedDay?.["20261107"]?.[0];
			if (!zeroedEntry) throw new Error("expected the day's entry");

			const zeroed = yield* asUserA.mutation(
				refs.public.readingLogs.updatePages,
				{ readingLogId: zeroedEntry.readingLogId, pagesRead: 0 },
			);
			assertEquals(zeroed, "Session removed");

			const clearedGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(clearedGroups.length, 1);

			// Below day one's position, the edit cannot go.
			const tooLow = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261107",
					pagesRead: 40,
					localToday: "20261231",
				},
			);
			assertEquals(tooLow, "Position too low");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("a day-mode re-read keeps its full day in the cell", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 400,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			// Day one and two: forward reading, positions 100 and 200.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 100,
				localToday: "20261231",
			});
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261106",
				pagesRead: 200,
				localToday: "20261231",
			});

			// Day three: re-read from page 150 to 250 — 100 physical pages,
			// 50 of progress. The day count rides along; the position moves
			// to 250 + the re-read's extra 50.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pages: 100,
				localToday: "20261231",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const thirdDay = groups.find((group) => "20261107" in group);
			const thirdEntry = thirdDay?.["20261107"]?.[0];
			if (!thirdEntry) throw new Error("expected the third entry");
			assertEquals(thirdEntry.pages, 100);

			const after = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = after[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 300);

			// The dialog corrects the total to where the user really is;
			// the day keeps its full physical count.
			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 250,
			});

			const corrected = yield* asUserA.query(refs.public.logs.all, {});
			const correctedLog = corrected[0];
			if (!correctedLog) throw new Error("expected one log");
			assertEquals(correctedLog.pagesRead, 250);

			const correctedGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const correctedDay = correctedGroups.find(
				(group) => "20261107" in group,
			);
			const correctedEntry = correctedDay?.["20261107"]?.[0];
			if (!correctedEntry) throw new Error("expected the third entry");
			assertEquals(correctedEntry.pages, 100);

			// Editing the day by its count moves the position by the same
			// amount.
			const edited = yield* asUserA.mutation(
				refs.public.readingLogs.updatePages,
				{ readingLogId: correctedEntry.readingLogId, pages: 60 },
			);
			assertEquals(edited, "Pages updated");

			const editedLog = (yield* asUserA.query(
				refs.public.logs.all,
				{},
			))[0];
			if (!editedLog) throw new Error("expected one log");
			assertEquals(editedLog.pagesRead, 260);

			const editedGroups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			const editedDay = editedGroups.find((group) => "20261107" in group);
			const editedEntry = editedDay?.["20261107"]?.[0];
			if (!editedEntry) throw new Error("expected the third entry");
			assertEquals(editedEntry.pages, 60);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("a day-mode backfill slots into history", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261105",
				pagesRead: 50,
				localToday: "20261231",
			});
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261109",
				pagesRead: 120,
				localToday: "20261231",
			});

			// Day seven read 40 pages on its own: the position lands at 90,
			// inside the history, and the later day's cell re-derives.
			yield* asUserA.mutation(refs.public.readingLogs.addSession, {
				dbMediaId: log.dbMediaId,
				eventDate: "20261107",
				pages: 40,
				localToday: "20261231",
			});

			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 3);

			const midDay = groups.find((group) => "20261107" in group);
			const midEntry = midDay?.["20261107"]?.[0];
			if (!midEntry) throw new Error("expected the mid entry");
			assertEquals(midEntry.pages, 40);

			const lastDay = groups.find((group) => "20261109" in group);
			const lastEntry = lastDay?.["20261109"]?.[0];
			if (!lastEntry) throw new Error("expected the last entry");
			assertEquals(lastEntry.pages, 30);

			const after = yield* asUserA.query(refs.public.logs.all, {});
			const afterLog = after[0];
			if (!afterLog) throw new Error("expected one log");
			assertEquals(afterLog.pagesRead, 120);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession trusts the client's local date over the clock", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			// A timezone ahead of the server can already be on a date the
			// server's UTC clock calls tomorrow.
			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20991231",
					pagesRead: 20,
					localToday: "20991231",
				},
			);
			assertEquals(result, "Session added");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession starts a book that is not being read", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "interested",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 20,
				},
			);
			assertEquals(result, "Session added");

			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			const logAfter = logsAfter[0];
			if (!logAfter) throw new Error("expected one log");
			assertEquals(logAfter.status, "reading");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession stores the total pages it starts with", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "tbr",
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");
			assertEquals(log.pageCount, undefined);

			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 20,
					pageCount: 350,
				},
			);
			assertEquals(result, "Session added");

			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			const logAfter = logsAfter[0];
			if (!logAfter) throw new Error("expected one log");
			assertEquals(logAfter.status, "reading");
			assertEquals(logAfter.pageCount, 350);
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("addSession with zero pages only stores total pages", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			const result = yield* asUserA.mutation(
				refs.public.readingLogs.addSession,
				{
					dbMediaId: log.dbMediaId,
					eventDate: "20261105",
					pagesRead: 0,
					pageCount: 300,
				},
			);
			assertEquals(result, "Book updated");

			// No session row for a day without reading.
			const groups = yield* asUserA.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groups.length, 0);

			const logsAfter = yield* asUserA.query(refs.public.logs.all, {});
			const logAfter = logsAfter[0];
			if (!logAfter) throw new Error("expected one log");
			assertEquals(logAfter.pageCount, 300);
			assertEquals(logAfter.status, "reading");
		}).pipe(Effect.provide(TestConfect.layer)),
	);

	it.effect("sessions from other users are invisible", () =>
		Effect.gen(function* () {
			const c = yield* TestConfect.TestConfect;
			yield* seedUser(c, USER_A_AUTH_ID);
			yield* seedUser(c, USER_B_AUTH_ID);

			const asUserA = asUser(c, USER_A_AUTH_ID);
			const asUserB = asUser(c, USER_B_AUTH_ID);

			yield* asUserA.mutation(refs.public.logs.add, {
				media: bookMedia,
				status: "reading",
				pageCount: 300,
			});

			const logs = yield* asUserA.query(refs.public.logs.all, {});
			const log = logs[0];
			if (!log) throw new Error("expected one log");

			yield* asUserA.mutation(refs.public.logs.update, {
				logId: log._id,
				status: "reading",
				pagesRead: 10,
			});

			const groupsB = yield* asUserB.query(
				refs.public.readingLogs.getAll,
				{},
			);
			assertEquals(groupsB.length, 0);
		}).pipe(Effect.provide(TestConfect.layer)),
	);
});
