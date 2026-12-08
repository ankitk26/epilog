import { RegisteredFunctions } from "@confect/server";
import databaseSchema from "../schema";
import groupLayer from "../../betterAuth.impl";

export default RegisteredFunctions.buildForGroup<typeof import("../../betterAuth.spec")["default"]>(databaseSchema, groupLayer);
