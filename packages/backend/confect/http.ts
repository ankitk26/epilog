import { HttpRouter as ConfectHttpRouter } from "@confect/server";
import * as Layer from "effect/Layer";
import { authComponent, createAuth } from "./betterAuth";

// No Effect HTTP routes yet; the router exists so the better-auth
// component can register its plain Convex routes alongside the
// Confect-managed catch-all.
const http = ConfectHttpRouter.make(Layer.empty);

authComponent.registerRoutes(http, createAuth);

export default http;
