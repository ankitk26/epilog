import { Effect, Schedule, Schema } from "effect";
import z from "zod";

export class ProviderUnavailable extends Schema.TaggedError<ProviderUnavailable>()(
	"ProviderUnavailable",
	{
		provider: Schema.String,
		detail: Schema.String,
	},
) {}

export class ProviderRejected extends Schema.TaggedError<ProviderRejected>()(
	"ProviderRejected",
	{
		provider: Schema.String,
		status: Schema.Number,
	},
) {}

export class ProviderBadPayload extends Schema.TaggedError<ProviderBadPayload>()(
	"ProviderBadPayload",
	{
		provider: Schema.String,
		detail: Schema.String,
	},
) {}

export type ProviderError =
	| ProviderUnavailable
	| ProviderRejected
	| ProviderBadPayload;

export const providerFetchFailureSchema = z.object({ status: z.number() });
export type ProviderFetchFailure = z.infer<typeof providerFetchFailureSchema>;

export type ProviderResponse<B> = { data: B | null; error: unknown };

export function isTransientProviderError(error: ProviderError): boolean {
	if (error._tag === "ProviderRejected") {
		return error.status >= 500 || error.status === 429;
	}
	if (error._tag === "ProviderUnavailable") {
		return !/\babort\b|timed out|not set/i.test(error.detail);
	}
	return false;
}

const describeCause = (cause: unknown): string => {
	if (cause instanceof Error) {
		if (/abort/i.test(cause.name) || /abort/i.test(cause.message)) {
			return "timed out";
		}
		return `${cause.name}: ${cause.message}`.slice(0, 300);
	}
	return JSON.stringify(cause)?.slice(0, 300) ?? "unknown error";
};

export function providerFetch<B>(
	provider: string,
	run: () => Promise<ProviderResponse<B>>,
): Effect.Effect<B, ProviderError> {
	const attempt = Effect.gen(function* () {
		const result = yield* Effect.tryPromise({
			try: run,
			catch: (cause): ProviderError =>
				new ProviderBadPayload({
					provider,
					detail: describeCause(cause),
				}),
		});

		if (result.error || result.data == null) {
			const failure = providerFetchFailureSchema.safeParse(result.error);
			const status = failure.success ? failure.data.status : undefined;
			if (status !== undefined && status >= 400 && status < 500) {
				return yield* new ProviderRejected({ provider, status });
			}
			return yield* new ProviderUnavailable({
				provider,
				detail:
					result.error instanceof Error
						? describeCause(result.error)
						: result.error
							? JSON.stringify(result.error).slice(0, 300)
							: "empty response",
			});
		}

		return result.data;
	});

	return attempt.pipe(
		Effect.retry({
			times: 2,
			schedule: Schedule.exponential("200 millis"),
			while: isTransientProviderError,
		}),
	);
}

const logProviderError = (error: ProviderError) =>
	Effect.sync(() => {
		const detail =
			"detail" in error ? error.detail : `status ${error.status}`;
		console.error(`[provider] ${error.provider} ${error._tag}: ${detail}`);
	});

export async function runProvider<A>(
	effect: Effect.Effect<A, ProviderError>,
): Promise<A> {
	return Effect.runPromise(
		effect.pipe(
			Effect.tapError(logProviderError),
			Effect.mapError(
				(error) =>
					new Error(`${error.provider} request failed`, {
						cause: error,
					}),
			),
		),
	);
}

export async function runProviderOrElse<A, F>(
	effect: Effect.Effect<A, ProviderError>,
	fallback: F,
): Promise<A | F> {
	return Effect.runPromise(
		effect.pipe(
			Effect.tapError(logProviderError),
			Effect.catchIf(
				() => true,
				() => Effect.succeed(fallback),
			),
		),
	);
}
