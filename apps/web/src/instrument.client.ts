import * as Sentry from "@sentry/tanstackstart-react";

const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
	Sentry.init({
		dsn,
		release: import.meta.env.DEV ? "development" : undefined,
		tracesSampleRate: import.meta.env.DEV ? 1 : 0.1,
		environment: import.meta.env.DEV ? "development" : "production",
		integrations: [Sentry.replayIntegration()],
		replaysSessionSampleRate: 0.1,
		replaysOnErrorSampleRate: 1,
		tunnel: import.meta.env.PROD ? "/sentry-tunnel" : undefined,
	});
}
