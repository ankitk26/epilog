import { ConvexFunctionDefinitions, RegisteredConvexFunction, type RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../devData.impl";

const forward = <Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) => (ctx: Ctx, args: Args) => handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<typeof import("../../devData.spec")["default"]>(databaseSchema, groupLayer);

export default {
["seedReadingDemo"]: RegisteredConvexFunction.register({ ...definitions["seedReadingDemo"], handler: forward(definitions["seedReadingDemo"].handler) }),
["listUsers"]: RegisteredConvexFunction.register({ ...definitions["listUsers"], handler: forward(definitions["listUsers"].handler) }),
["clearReadingDemo"]: RegisteredConvexFunction.register({ ...definitions["clearReadingDemo"], handler: forward(definitions["clearReadingDemo"].handler) }),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<typeof import("../../devData.spec")["default"]>;
