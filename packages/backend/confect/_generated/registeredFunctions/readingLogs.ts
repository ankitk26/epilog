import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../readingLogs.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../readingLogs.spec")["default"]>(databaseSchema, groupLayer);

export default {
["getAll"]: RegisteredConvexFunction.register({ ...definitions["getAll"], handler: forward(definitions["getAll"].handler) }),
["seedNovemberDemo"]: RegisteredConvexFunction.register({ ...definitions["seedNovemberDemo"], handler: forward(definitions["seedNovemberDemo"].handler) }),
["updatePages"]: RegisteredConvexFunction.register({ ...definitions["updatePages"], handler: forward(definitions["updatePages"].handler) }),
["addSession"]: RegisteredConvexFunction.register({ ...definitions["addSession"], handler: forward(definitions["addSession"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../readingLogs.spec")["default"]>;
