// Native Convex functions for the better-auth component. The component
// references these via `internal.betterAuth`, so they must be registered
// under the `betterAuth` group name.
import { createClient } from "@convex-dev/better-auth";
import type { AuthFunctions, GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { internal } from "../convex/_generated/api";
import type { DataModel } from "../convex/_generated/dataModel";
import { query } from "../convex/_generated/server";
import { components } from "./_generated/components";
import authConfig from "./auth";

const siteUrl = process.env.SITE_URL!;

const authFunctions: AuthFunctions = internal.betterAuth;

export const authComponent = createClient<DataModel>(components.betterAuth, {
	authFunctions,
	triggers: {
		user: {
			onCreate: async (ctx, doc) => {
				await ctx.db.insert("users", {
					email: doc.email,
					authId: doc._id,
				});
			},
			onUpdate: async (ctx, newDoc) => {
				if (!newDoc) {
					return;
				}
				const user = await ctx.db
					.query("users")
					.withIndex("by_auth_id", (q) => q.eq("authId", newDoc._id))
					.first();

				if (!user) {
					return;
				}

				await ctx.db.patch(user._id, {
					email: newDoc.email,
				});
			},
		},
	},
});

export const createAuth = (ctx: GenericCtx<DataModel>) => {
	return betterAuth({
		baseURL: siteUrl,
		database: authComponent.adapter(ctx),
		session: {
			// Sliding window: sessions stay valid for 30 days of inactivity and
			// extend once per day while the app is used. The Convex adapter
			// disables Better Auth's cookie cache, so it is not configured here.
			expiresIn: 60 * 60 * 24 * 30,
			updateAge: 60 * 60 * 24,
		},

		socialProviders: {
			google: {
				// SAFETY: deployment configuration requires these environment variables.
				clientId: process.env.GOOGLE_CLIENT_ID as string,
				// SAFETY: deployment configuration requires these environment variables.
				clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,

				// Google only issues a refresh token the first time a user consents to your app. If the user has already authorized your app, subsequent OAuth flows will only return an access token, not a refresh token.
				// To always get a refresh token, you can set the accessType to offline, and prompt to select_account+consent in the provider options
				// Source - BETTER-AUTH Docs
				accessType: "offline",
				prompt: "select_account",
			},
		},
		plugins: [
			// The Convex plugin is required for Convex compatibility
			convex({ authConfig }),
		],
	});
};

// Example function for getting the current user
// Feel free to edit, omit, etc.
export const getCurrentUser = query({
	args: {},
	handler: async (ctx) => {
		return await authComponent.getAuthUser(ctx);
	},
});

export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();
