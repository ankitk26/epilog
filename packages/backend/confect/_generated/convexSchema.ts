import { defineSchema as $defineSchema } from "convex/server";
import { Table as $Table } from "@confect/server";

import logs from "./tables/logs";
import media from "./tables/media";
import movieEvents from "./tables/movieEvents";
import readingLogs from "./tables/readingLogs";
import users from "./tables/users";

export default $defineSchema({
  logs: $Table.tableDefinition(logs),
  media: $Table.tableDefinition(media),
  movieEvents: $Table.tableDefinition(movieEvents),
  readingLogs: $Table.tableDefinition(readingLogs),
  users: $Table.tableDefinition(users),
});
