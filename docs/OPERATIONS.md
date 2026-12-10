# Deployment, privacy and limitations

## Docker and database upgrades

Use the full Compose stack in the project root for local development. It binds the UI, API and database to loopback. The frontend proxies `/api/v1` to the backend container. PostgreSQL data and uploads use separate named volumes. Keep both when recreating containers. The frontend container serves Vite in development mode. For production, serve the frontend build behind HTTPS, use the same-origin API proxy and run the backend with `NODE_ENV=production`.

PostgreSQL runs files in `docker-entrypoint-initdb.d` only when initializing an empty data volume. On an existing database, apply only missing migrations in numeric order. For example, on an existing Compose database that already has migration 010:

```sh
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/migrations/011_prescription_analysis_queue.sql
```

Back up the database and private upload volume before upgrades. Do not remove or replace existing volumes to apply migrations.

## Optional real AI provider

Configure these variables privately in the backend environment or the Compose root `.env`:

| Variable | Purpose |
| --- | --- |
| `LLM_PROVIDER=openai` | Enables the OpenAI Responses adapter |
| `OPENAI_API_KEY` | Backend-only credential |
| `OPENAI_MODEL` | A model that accepts PDF/image input and strict structured outputs, for example `gpt-4.1-mini` |
| `LLM_ALLOW_EXTERNAL_PROCESSING=true` | Explicit operator authorization for transmitting prescriptions |

With no provider, uploads remain available and analyses stay queued. `LLM_PROVIDER=mock` is only for non-production development and returns a labeled fixture. Never publish API keys, include them in frontend build variables, or put them in Docker images. Test real-provider connectivity using a fictional, non-sensitive PDF.

The worker sends document bytes directly over TLS to the provider, uses a generic filename, sets `store: false`, and saves only validated summary fields. It sends no separate account metadata, stores no new raw provider output, and does not log documents, provider responses or credentials. The document itself can contain personal information. Enable external processing only after you have permission to send those documents and have confirmed suitable vendor data controls. `store: false` has a narrower scope than zero retention. Historical raw displays or records created before this change are outside the new retention rule. [File inputs](https://developers.openai.com/api/docs/guides/file-inputs) · [Provider data controls](https://developers.openai.com/api/docs/guides/your-data)

## Known limitations

- Summaries are informational, can be incomplete or wrong, and must be checked against the original prescription.
- The worker polls every five seconds. Each attempt times out after 30 seconds. Expired 60-second leases are reclaimed, with a maximum of two attempts per document. A provider may still have processed a request when the local connection drops.
- The per-patient budget is 20 reserved attempts per UTC day, including retries and interrupted attempts. Additional jobs remain queued until the next UTC day. The counter is independent of the file, so deletion cannot return an attempt.
- Private upload storage is a local filesystem. Deployments with multiple backend instances must share that storage or replace it with private object storage. Encrypt and back it up together with PostgreSQL.
- Password recovery by email, reminders and production-grade deployment automation are outside this project. Change-password and first-login temporary password replacement are supported.

## Submission verification status

- Mock prescription processing and manual retry were tested locally.
- Live external-provider verification remains pending because provider
  authentication was unsuccessful.
- The assignment requests raw LLM response storage. The current
  implementation intentionally stores validated summaries instead of
  new raw responses to reduce sensitive-data retention.
- Manual retry authorization and concurrent retry tests passed.
  The integration suite reports 23 passing tests.
- Browser checks for specialization filtering, URL persistence,
  responsive layouts and keyboard navigation were completed manually.
