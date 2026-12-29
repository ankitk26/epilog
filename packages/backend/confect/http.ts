import { HttpRouter as ConfectHttpRouter } from "@confect/server";
import * as Layer from "effect/Layer";
import { authComponent, createAuth } from "./betterAuth";

const http = ConfectHttpRouter.make(Layer.empty);

authComponent.registerRoutes(http, createAuth);

export default http;
