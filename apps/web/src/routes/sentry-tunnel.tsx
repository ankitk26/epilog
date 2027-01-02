import * as Sentry from "@sentry/tanstackstart-react";
import { createFileRoute } from "@tanstack/react-router";

const dsn = process.env.VITE_SENTRY_DSN ?? process.env.SENTRY_DSN;

export const Route = createFileRoute("/sentry-tunnel")({
	server: dsn
		? Sentry.createSentryTunnelRoute({ allowedDsns: [dsn] })
		: {
				handlers: {
					POST: () => new Response(null, { status: 404 }),
				},
			},
});
