# Production deployment investigation

Vercel compiled `ui-redesign` commit `7522c7d` successfully. The Production deployment then failed with `cron_jobs_limits_reached` while publishing the build. Its native cron requested an hourly run, and the Hobby plan accepts at most one run per day. The same commit deployed successfully to Preview, which omitted the native schedule. [Production build](https://vercel.com/vast4/digital-estate/3rLbSBqo6RKRtnGRmeCkpsobncJq) · [Vercel cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

The release candidate uses an external hourly scheduler by default. The authenticated `/api/cron/checkins` endpoint and Production `CRON_SECRET` validation still apply. See the [scheduler setup](../README.md#hourly-safety-checks). Production lacked a `CRON_SECRET` setting when checked on December 13, 2026. The scheduler and the app need the same secret.

## Mouli branch and merge builds

| Revision | Target | Error from build log |
| --- | --- | --- |
| [`308e5da`](https://vercel.com/vast4/digital-estate/BB2k7MUguYCzu5TFGDhHVVRT9PLf) | Mouli preview | `TS18047` at `src/lib/services/verification.ts:88` and `:104`. The beneficiary may be null. |
| [`673a94d`](https://vercel.com/vast4/digital-estate/FDYnEFU7pQgYvRGFzaMNGQSzfdTy) | Mouli preview | The same `TS18047`, reported at `verification.ts:110`. |
| [`668a2a9`](https://vercel.com/vast4/digital-estate/FnpgfXsg3PWWHGFczgZRD1LkV1eZ) | Mouli preview | Next.js could not parse `next.config.ts` because it contained unresolved Git conflict markers. |
| [`a4b5756`](https://vercel.com/vast4/digital-estate/F3v55TCwTJtjbZBzmW9Ew2dvnHkF) | Mouli preview | The same configuration parse failure. |
| [`b175850`](https://vercel.com/vast4/digital-estate/4trBH1Be58iJ9M2Ze8tyZnMhBb6Z) | `main` production from PR #1 | The same configuration parse failure. |
| [`115b399`](https://vercel.com/vast4/digital-estate/5jc8ctbL6xhQi8QaczBx5rQ1D5uB) | `main` production from PR #3 | The same configuration parse failure. This was the head of `main` when reviewed. |

The historical previews and both merges remain recorded as failed deployments. Those earlier `next.config.ts` merge-conflict markers and nullable beneficiary dereferences in `src/lib/services/verification.ts` have since been resolved in `main` (which now validates `ben` before reading beneficiary details and uses a clean Next.js config plus conditional `vercel.ts` cron scheduling). Keep `tests/unit/vercel-config.test.ts` and `tests/integration/workflow-engine.test.ts` passing across future reconciliations.
