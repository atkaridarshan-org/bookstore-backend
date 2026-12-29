# bookstore-backend

The Bookstore REST API: an Express service that stores books in MongoDB. The `bookstore-frontend` UI calls it under `/api/books`.

Part of the **Bookstore** project (with `bookstore-frontend`), owned by `bookstore-team`. CI files under `.github/` are owned by `platform-team` (see `.github/CODEOWNERS`).

## API

| Method | Path | Body | Response |
|---|---|---|---|
| `GET` | `/` | | Welcome text with the running version, e.g. `... - v1.2.3` |
| `GET` | `/healthz` | | `200` while the process is up (liveness probe) |
| `GET` | `/api/books` | | `{ count, data: [book] }` |
| `GET` | `/api/books/:id` | | `book` |
| `POST` | `/api/books` | `{ title, author, publishYear }` | `201` and the created `book` |
| `PUT` | `/api/books/:id` | `{ title, author, publishYear }` | `{ message }` |
| `DELETE` | `/api/books/:id` | | `{ message }` |

A `book` is `{ _id, title, author, publishYear, createdAt, updatedAt }`. All three input fields are required.

## Configuration

All configuration comes from environment variables, so the same image runs in every environment.

| Variable | Default | Meaning |
|---|---|---|
| `mongoDBURL` | none (required) | MongoDB connection string |
| `PORT` | `8000` in the image | HTTP port |
| `LOG_LEVEL` | `info` | pino log level |
| `NODE_ENV` | `production` in the image | Anything else switches logs to human-readable output via pino-pretty |
| `APP_VERSION` | set at build time | `X.Y.Z` for a release, `main-<short sha>` for a main build; reported by `GET /` |

Logs are JSON lines on stdout in production, in the [org's log format](https://github.com/atkaridarshan-org/.github/blob/main/docs/logging.md). Health checks are not logged.

## Run locally

With Docker (API and MongoDB):

```bash
docker compose up --build
curl localhost:8000/api/books
```

Without Docker, against your own MongoDB:

```bash
cp .env.sample .env   # then set mongoDBURL
npm install
npm run dev           # nodemon, pretty logs
```

To run the UI against it, start `bookstore-frontend` with `npm run dev`; it calls `http://localhost:8000` by default.

## Build and release

CI is defined in `.github/workflows/ci.yml` and runs the org's shared pipelines from `atkaridarshan-org/ci-workflows`:

- Pull request: `npm ci`, a syntax check of every module, and an image build that fails on a [critical vulnerability with a fix](https://github.com/atkaridarshan-org/ci-workflows#when-a-vulnerability-blocks-a-build).
- Merge to `main`: the image is published to Amazon ECR as `bookstore-backend:main-<short sha>`, which the dev environment follows automatically.
- Tag `vX.Y.Z`: the image is built for amd64 and arm64, pushed to Amazon ECR, scanned and signed with cosign, with a signed SBOM and build provenance. A critical vulnerability with a fix stops the release. Last, it is tagged `bookstore-backend:X.Y.Z`.

To release:

```bash
git tag v1.2.3 && git push origin v1.2.3
```

The version is not edited in code: CI passes it to the Docker build as `APP_VERSION`. What each version changed is under [Releases](https://github.com/atkaridarshan-org/bookstore-backend/releases), which CI creates after the image is published, from the titles of the merged pull requests.

Deployment is handled in `platform-gitops`:

- **Staging:** Kargo deploys a new release by itself.
- **Prod:** Kargo then opens a pull request there. Merging it deploys the same image.
- **Both:** the new version is [checked on one of four pods](https://github.com/atkaridarshan-org/platform-gitops/blob/main/docs/canary-releases.md) before it replaces the old one.
- **Roll back:** first stop Kargo from moving forward again, then revert that commit, as described under [Common tasks](https://github.com/atkaridarshan-org/platform-gitops#common-tasks).

## How the image is built

- Two stages: production dependencies are installed with `npm ci --omit=dev` in the first, and the runtime stage copies only those plus the source. Both stages use the same Node 24 base, so native modules match.
- Runs as the image's unprivileged `node` user (uid 1000), as the cluster's Pod Security and Kyverno rules require.
- Started with `node index.js` rather than `npm start`, because npm does not pass SIGTERM on to the app and pods would take the full grace period to stop.
- No `.env` file is copied into the image; `.dockerignore` keeps all `.env*` files out of the build context.

## Health checks

- Liveness: `GET /healthz`. It does not touch MongoDB, so a database outage does not restart running pods.
- Readiness: `GET /healthz` too. The service starts listening only after it has connected to MongoDB, so a new pod gets no traffic before that. If the database fails later, the pods stay ready and the API answers `500`.

## In the developer portal

`catalog-info.yaml` registers this repo in Backstage: the `bookstore` system, this component, the `bookstore-api` API and the `bookstore-mongodb` database. The API is described in `docs/openapi.yaml`; change it together with the routes.

The component's name must stay equal to the Helm release name in `platform-gitops`, because the portal finds pods by the label the chart derives from it. `mkdocs.yml` and `docs/` become the Docs tab.

## Known gaps

- There are no automated tests yet; CI checks installation and syntax, and the image build.
- Local MongoDB is `mongo:4.4`, while the cluster runs MongoDB 7.0. The local version still has to be raised to match.
