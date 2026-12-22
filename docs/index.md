# bookstore-backend

The Bookstore REST API: an Express service that stores books in MongoDB. Owned by `bookstore-team`.

## Where it fits

```text
browser -> shared gateway -> /api  -> bookstore-backend -> MongoDB
                          -> /     -> bookstore-frontend
```

The UI and the API share one hostname per environment, so the browser needs no cross-origin requests.

## API

The full description is the `bookstore-api` entity in the developer portal, written in `docs/openapi.yaml`. When you change a route, change that file in the same pull request.

## How it behaves

- Liveness is `GET /healthz`, which does not touch MongoDB. A database outage therefore does not restart the pods.
- The service exits at startup if it cannot reach MongoDB, and Kubernetes restarts it until it can.
- `GET`, `PUT` and `DELETE` on `/api/books/:id` answer `404` for an unknown or malformed id.

When something is broken, follow the [runbook](runbook.md).

Running, configuring and releasing the service are covered in the [README](https://github.com/atkaridarshan-org/bookstore-backend#readme).
