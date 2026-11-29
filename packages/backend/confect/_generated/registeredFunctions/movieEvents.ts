import {
	ConvexFunctionDefinitions,
	RegisteredConvexFunction,
	type RegisteredFunctions,
} from "@confect/server";
import groupLayer from "../../movieEvents.impl";
import databaseSchema from "../schema";

const forward =
	<Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) =>
	(ctx: Ctx, args: Args) =>
		handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<
	(typeof import("../../movieEvents.spec"))["default"]
>(databaseSchema, groupLayer);

export default {
	["add"]: RegisteredConvexFunction.register({
		...definitions["add"],
		handler: forward(definitions["add"].handler),
	}),
	["updateEventDate"]: RegisteredConvexFunction.register({
		...definitions["updateEventDate"],
		handler: forward(definitions["updateEventDate"].handler),
	}),
	["remove"]: RegisteredConvexFunction.register({
		...definitions["remove"],
		handler: forward(definitions["remove"].handler),
	}),
	["getAll"]: RegisteredConvexFunction.register({
		...definitions["getAll"],
		handler: forward(definitions["getAll"].handler),
	}),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<
	(typeof import("../../movieEvents.spec"))["default"]
>;
