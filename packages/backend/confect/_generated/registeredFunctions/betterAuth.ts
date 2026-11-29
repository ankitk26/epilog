import { RegisteredFunctions } from "@confect/server";
import groupLayer from "../../betterAuth.impl";
import databaseSchema from "../schema";

export default RegisteredFunctions.buildForGroup<
	(typeof import("../../betterAuth.spec"))["default"]
>(databaseSchema, groupLayer);
