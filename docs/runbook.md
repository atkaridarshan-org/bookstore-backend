# Bookstore runbook

What to do when the shop is down or misbehaves. It covers the UI, the API and the database. The commands need cluster access and use prod; for another environment, change the namespace.

## Find the broken part

```bash
for path in / /api/books; do curl -s -o /dev/null -w "$path %{http_code}\n" https://bookstore.<domain>$path; done
kubectl -n bookstore-prod get pods
```

| `/` | `/api/books` | Look at |
|---|---|---|
| 200 | 200 | The shop works. Compare the time and the version with the report. |
| 200 | 500 | [The database](#the-api-answers-500) |
| 200 | 502, 503 or 504 | [The API pods](#pods-do-not-start) |
| 502, 503 or 504 | 200 | The frontend pods, the same way |
| Error | Error | [The address](#nothing-answers) |

If it started right after a deployment, [roll back](#roll-back) first and look for the cause afterwards.

## The API answers 500

The API runs but cannot use the database. It stays ready on purpose, so the pods look healthy.

```bash
kubectl -n bookstore-prod logs -l app.kubernetes.io/name=bookstore-backend --tail=200 | grep '"level":"error"'
kubectl -n bookstore-prod get pod bookstore-mongodb-0
kubectl -n bookstore-prod logs bookstore-mongodb-0 --tail=50
kubectl -n bookstore-prod exec bookstore-mongodb-0 -- df -h /data/db
```

- **MongoDB is not running:** `kubectl -n bookstore-prod describe pod bookstore-mongodb-0` says why.
- **The disk is full:** make it larger; it cannot be made smaller again. Do not delete files in `/data/db`. Kubernetes refuses a new size in the StatefulSet, so change the disk's claim itself:

  ```bash
  kubectl -n bookstore-prod patch pvc data-bookstore-mongodb-0 -p '{"spec":{"resources":{"requests":{"storage":"10Gi"}}}}'
  ```

- **MongoDB runs, but the errors mention authentication:** the password in the Secret `bookstore-backend-db` is not the one in the database. Changing a Secret does not change the database.

The API reconnects by itself once MongoDB is back.

## Pods do not start

```bash
kubectl -n bookstore-prod describe pod -l app.kubernetes.io/name=bookstore-backend
kubectl -n bookstore-prod logs -l app.kubernetes.io/name=bookstore-backend --previous
```

| You see | Cause |
|---|---|
| `Failed to connect to MongoDB` in the log | The API exits when it cannot reach the database at startup. Fix [the database](#the-api-answers-500); the pods recover by themselves. |
| `CreateContainerConfigError` | The Secret `bookstore-backend-db` is missing |
| `ImagePullBackOff` | The version does not exist in the registry |
| No new pod, and events that mention Kyverno | The image, or its SBOM, is not signed by the shared pipeline |

## Nothing answers

```bash
kubectl -n bookstore-prod get httproute
kubectl -n gateway get gateway
dig +short bookstore.<domain>
```

If other addresses on the same domain fail too, the problem is the shared gateway, not Bookstore. Tell `platform-team`.

## Read the logs

In Grafana, open the **Logs explorer** dashboard, or use this query in Explore:

```logql
{namespace="bookstore-prod", container="bookstore-backend"} | level="error"
```

## Roll back

In staging and prod, a new version of the API first runs on one of four pods. If it answers with errors or slowly there, the old version comes back by itself; see [After a rollback](https://github.com/atkaridarshan-org/platform-gitops/blob/main/docs/canary-releases.md#after-a-rollback). For a problem that this check did not notice, roll back by hand:

In `platform-gitops`, revert the pull request that deployed the version. First stop Kargo from moving forward again; see [Common tasks](https://github.com/atkaridarshan-org/platform-gitops#common-tasks).

A rollback does not change data. If data is lost or damaged, follow [Restore a database](https://github.com/atkaridarshan-org/platform-gitops/blob/main/docs/restore-database.md).
