import * as Sentry from "@sentry/tanstackstart-react";

// SAFETY: only this module writes the init flag, so the augmented global
// differs from plain globalThis by that one optional property.
const globalForSentry = globalThis as typeof globalThis & {
	__epilogSentryServerInitialized?: boolean;
};

const dsn =
	import.meta.env.VITE_SENTRY_DSN ??
	process.env.VITE_SENTRY_DSN ??
	process.env.SENTRY_DSN;

const isProduction = process.env.NODE_ENV === "production";

if (dsn && !globalForSentry.__epilogSentryServerInitialized) {
	globalForSentry.__epilogSentryServerInitialized = true;
	Sentry.init({
		dsn,
		tracesSampleRate: isProduction ? 0.1 : 1,
		environment: isProduction ? "production" : "development",
	});
}
