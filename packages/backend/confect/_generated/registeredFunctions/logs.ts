import {
	ConvexFunctionDefinitions,
	RegisteredConvexFunction,
	type RegisteredFunctions,
} from "@confect/server";
import groupLayer from "../../logs.impl";
import databaseSchema from "../schema";

const forward =
	<Ctx, Args, Returns>(handler: (ctx: Ctx, args: Args) => Promise<Returns>) =>
	(ctx: Ctx, args: Args) =>
		handler(ctx, args);

const definitions = ConvexFunctionDefinitions.buildForGroup<
	(typeof import("../../logs.spec"))["default"]
>(databaseSchema, groupLayer);

export default {
	["all"]: RegisteredConvexFunction.register({
		...definitions["all"],
		handler: forward(definitions["all"].handler),
	}),
	["getLoggedStatuses"]: RegisteredConvexFunction.register({
		...definitions["getLoggedStatuses"],
		handler: forward(definitions["getLoggedStatuses"].handler),
	}),
	["getBySourceMediaId"]: RegisteredConvexFunction.register({
		...definitions["getBySourceMediaId"],
		handler: forward(definitions["getBySourceMediaId"].handler),
	}),
	["add"]: RegisteredConvexFunction.register({
		...definitions["add"],
		handler: forward(definitions["add"].handler),
	}),
	["remove"]: RegisteredConvexFunction.register({
		...definitions["remove"],
		handler: forward(definitions["remove"].handler),
	}),
	["updateStatus"]: RegisteredConvexFunction.register({
		...definitions["updateStatus"],
		handler: forward(definitions["updateStatus"].handler),
	}),
	["update"]: RegisteredConvexFunction.register({
		...definitions["update"],
		handler: forward(definitions["update"].handler),
	}),
	["updateCover"]: RegisteredConvexFunction.register({
		...definitions["updateCover"],
		handler: forward(definitions["updateCover"].handler),
	}),
	["bulkUpdateStatus"]: RegisteredConvexFunction.register({
		...definitions["bulkUpdateStatus"],
		handler: forward(definitions["bulkUpdateStatus"].handler),
	}),
	["bulkDelete"]: RegisteredConvexFunction.register({
		...definitions["bulkDelete"],
		handler: forward(definitions["bulkDelete"].handler),
	}),
} as RegisteredFunctions.RegisteredFunctionsForGroupSpec<
	(typeof import("../../logs.spec"))["default"]
>;
