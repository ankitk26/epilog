import { GroupSpec, Spec } from "@confect/core";
import betterAuth from "../betterAuth.spec";
import devData from "../devData.spec";
import logs from "../logs.spec";
import movieEvents from "../movieEvents.spec";
import readingLogs from "../readingLogs.spec";
import users from "../users.spec";

const spec: Spec.Spec<{
  readonly betterAuth: GroupSpec.NamedAt<typeof betterAuth, "betterAuth">;
  readonly devData: GroupSpec.NamedAt<typeof devData, "devData">;
  readonly logs: GroupSpec.NamedAt<typeof logs, "logs">;
  readonly movieEvents: GroupSpec.NamedAt<typeof movieEvents, "movieEvents">;
  readonly readingLogs: GroupSpec.NamedAt<typeof readingLogs, "readingLogs">;
  readonly users: GroupSpec.NamedAt<typeof users, "users">;
}> = Spec.fromGroups({
  ["betterAuth"]: betterAuth,
  ["devData"]: devData,
  ["logs"]: logs,
  ["movieEvents"]: movieEvents,
  ["readingLogs"]: readingLogs,
  ["users"]: users,
}) as typeof spec;

export default spec;
