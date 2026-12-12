import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../users.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../users.spec")["default"]>(databaseSchema, groupLayer);

export default {
["me"]: RegisteredConvexFunction.register({ ...definitions["me"], handler: forward(definitions["me"].handler) }),
["updateMediaTypes"]: RegisteredConvexFunction.register({ ...definitions["updateMediaTypes"], handler: forward(definitions["updateMediaTypes"].handler) }),
["updateDefaultMediaType"]: RegisteredConvexFunction.register({ ...definitions["updateDefaultMediaType"], handler: forward(definitions["updateDefaultMediaType"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../users.spec")["default"]>;
