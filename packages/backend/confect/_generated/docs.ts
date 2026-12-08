import type { Document } from "@confect/server";
import type schemaDefinition from "./schema";

export type LogsDoc = Document.Document<typeof schemaDefinition, "logs">;
export type MediaDoc = Document.Document<typeof schemaDefinition, "media">;
export type MovieEventsDoc = Document.Document<typeof schemaDefinition, "movieEvents">;
export type ReadingLogsDoc = Document.Document<typeof schemaDefinition, "readingLogs">;
export type UsersDoc = Document.Document<typeof schemaDefinition, "users">;

export interface Docs {
  logs: LogsDoc;
  media: MediaDoc;
  movieEvents: MovieEventsDoc;
  readingLogs: ReadingLogsDoc;
  users: UsersDoc;
}
