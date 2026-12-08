import { DatabaseSchema as $DatabaseSchema } from "@confect/server";

import logs from "./tables/logs";
import media from "./tables/media";
import movieEvents from "./tables/movieEvents";
import readingLogs from "./tables/readingLogs";
import users from "./tables/users";

const databaseSchema: $DatabaseSchema.DatabaseSchema<{
  readonly logs: typeof logs;
  readonly media: typeof media;
  readonly movieEvents: typeof movieEvents;
  readonly readingLogs: typeof readingLogs;
  readonly users: typeof users;
}> = $DatabaseSchema.make({
  logs,
  media,
  movieEvents,
  readingLogs,
  users,
});

export default databaseSchema;
