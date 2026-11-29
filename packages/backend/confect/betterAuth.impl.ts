import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Layer from "effect/Layer";
import databaseSchema from "./_generated/schema";
import { getCurrentUser, onCreate, onDelete, onUpdate } from "./betterAuth";
import betterAuth from "./betterAuth.spec";

const getCurrentUserImpl = FunctionImpl.make(
	databaseSchema,
	betterAuth,
	"getCurrentUser",
	getCurrentUser,
);

const onCreateImpl = FunctionImpl.make(
	databaseSchema,
	betterAuth,
	"onCreate",
	onCreate,
);

const onUpdateImpl = FunctionImpl.make(
	databaseSchema,
	betterAuth,
	"onUpdate",
	onUpdate,
);

const onDeleteImpl = FunctionImpl.make(
	databaseSchema,
	betterAuth,
	"onDelete",
	onDelete,
);

export default GroupImpl.make(databaseSchema, betterAuth).pipe(
	Layer.provide(getCurrentUserImpl),
	Layer.provide(onCreateImpl),
	Layer.provide(onUpdateImpl),
	Layer.provide(onDeleteImpl),
	GroupImpl.finalize,
);
