# Deploying to Vercel

## One-time setup

1. Push the repository to GitHub.
2. In Vercel, **Add New → Project** and import it. The framework preset is
   detected as Next.js; leave the build command and output directory alone.
3. Add environment variables under **Settings → Environment Variables**, for
   Production *and* Preview:

   | Name | Value | Exposure |
   |---|---|---|
   | `APPS_SCRIPT_URL` | The `/exec` URL | Server only |
   | `APPS_SCRIPT_TOKEN` | The read token | Server only |
   | `NEXT_PUBLIC_DEFAULT_LOCALE` | `bn` | Public |

   Leave `NEXT_PUBLIC_API_BASE` **unset** on Vercel. The web app calls its own
   routes on the same origin; that variable exists for the Android build.

4. Deploy, then open `/api/health`. A healthy response looks like:

   ```json
   {"ok":true,"espRows":1234,"refRows":18,"lastWrite":"...","lastWriteAgeSeconds":42}
   ```

## Verifying the deployment

| Check | Expected |
|---|---|
| `GET /` | 307 to `/bn` |
| `GET /bn` | 200, `<html lang="bn">` |
| `GET /en` | 200, `<html lang="en">` |
| `GET /api/health` | 200 when configured; `503` + `NOT_CONFIGURED` when not |
| Header status dot | Green when the node wrote within 5 minutes, amber when older |

If `/api/health` returns `401 UNAUTHORISED`, the token is wrong. If it returns
`502 UPSTREAM_MALFORMED` mentioning an HTML page, the Apps Script deployment's
access is not set to **Anyone with the link**.

## Secrets

The Apps Script URL and token exist in exactly two places: Vercel's environment
variables and your local `.env.local`. They are never committed, never given a
`NEXT_PUBLIC_` prefix, and never included in an error response — `UpstreamError`
details deliberately carry the action name rather than the request URL, because
the URL contains the token.

If a token is ever exposed, rotate it in the Apps Script and update both places.

## CORS

`src/lib/api-response.ts` holds an explicit origin allowlist:
`capacitor://localhost`, `https://localhost`, localhost dev ports, and the Vercel
origin (read from `VERCEL_PROJECT_PRODUCTION_URL`). Extra origins can be added
with the `ALLOWED_ORIGINS` variable, comma separated.

**Never set this to `*`.** These routes accept `POST`, and a wildcard would let
any page on the internet append rows to the study's data.

## Caching

List endpoints are cached for 20 s at the edge, `latest` for 10 s. The node
writes every 30 s, so polling harder returns the same number while consuming
Apps Script quota, which is a real daily limit.
