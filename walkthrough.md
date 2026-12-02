# Security Summary

**Reviewed Files**: 12
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Farm & Spray Role Access | `backend/src/routes/farmRoutes.ts` | 45, 72 | Any authenticated role including `LABORATORY` could list farm records, and individual farm lookup had no dedicated endpoint check. | Medium | Fixed | Restricted `GET /api/farms` and added `GET /api/farms/:id` with `requireRole('FARMER', 'EXPORTER', 'ADMIN')` and strict `farmerId` ownership validation. |
| Spray History Role Access | `backend/src/routes/sprayPhiRoutes.ts` | 26, 67 | `LABORATORY` users could read farmer spray logs directly instead of focusing solely on batch testing. | Medium | Fixed | Restricted `GET /api/sprays` and `GET /api/sprays/:id` to `FARMER`, `EXPORTER`, and `ADMIN`, preserving farmer ownership isolation. |
| Batch Registration & Exporter Scope | `backend/src/routes/mrlExportRoutes.ts` | 229, 275, 334 | Exporters could invoke `POST /api/batches`, view batches without an export destination, and laboratory users received unmasked producer names on batch listings. | High | Fixed | Restricted `POST /api/batches` to `FARMER` and `ADMIN`, scoped `EXPORTER` batch queries to export-designated batches (`exportDestination`), and masked producer names for `LABORATORY` users. |
| Laboratory Report Ownership & Exporter Scope | `backend/src/routes/labAdminRoutes.ts` | 49, 95, 137 | Laboratory users could read reports issued by other laboratories, lacked a scoped report update endpoint, and exporters could view reports for non-export batches. | High | Fixed | Scoped `GET /api/laboratory/reports` and `GET /api/laboratory/reports/:id` by role (`FARMER` own batches, `EXPORTER` export-designated batches, `LABORATORY` own lab/analyst), and added `PUT /api/laboratory/reports/:id` enforcing lab/analyst ownership. |
| Frontend Cross-Role Route Isolation | `src/App.tsx` | 106, 112 | `/farmer` and `/exporter` shared unseparated route guards on the client. | Low | Fixed | Separated `/farmer` (`allowedRoles={['FARMER', 'ADMIN']}`) and `/exporter` (`allowedRoles={['EXPORTER', 'ADMIN']}`) behind `ProtectedRoute`. |
| Transitive Package Advisories | `package.json` | — | `bun audit` flagged transitive advisories in `@grpc/grpc-js` (via Firebase SDKs) and `esbuild` (via Vite/TSX dev tooling). | Low | Needs Follow-Up | Track upstream Firebase and Vite/TSX major releases when upgrading dependencies; dev-server tooling is not exposed as a public production runtime endpoint. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Permanent Signing Key | `backend/src/config/env.ts` | Requires an explicit `JWT_SECRET` environment variable (minimum 32 characters in production) with no hardcoded or auto-generated fallback secret. |
| Password Hashing & Self-Registration | `backend/src/routes/authRoutes.ts` | Hashes passwords with `bcryptjs` (cost factor 10) and limits self-registration strictly to `FARMER`, `EXPORTER`, and `LABORATORY` (blocking `ADMIN` self-signup). |
| Session Cookies & JWT Validation | `backend/src/middleware/auth.ts` | Pins JWT verification to `HS256` with `issuer`, `audience`, and `tokenType: 'access'` checks, stores sessions in `HttpOnly` cookies (never `localStorage`), checks `isActive` on every request, and validates origin/`X-Requested-With` on cookie-authenticated mutations. |
| Administrator Privileges | `backend/src/routes/mrlExportRoutes.ts`, `backend/src/routes/labAdminRoutes.ts` | Protects MRL regulatory writes (`POST/PUT /api/mrl`), user directory and account status updates (`GET/PUT /api/admin/users`), reference crop/pesticide creation, and analytics behind `requireRole('ADMIN')`. |
| Parameterized Database Access | `src/db/index.ts`, `backend/src/routes/*.ts` | Executes all PostgreSQL queries through Drizzle ORM parameter bindings and verifies SSL/Unix-socket configuration cleanly. |

## PoC Verification

### Unscoped Laboratory Report Access & Modification
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Laboratory Report Access (Missing Ownership Check) |
| Impact | High |
| Affected File | `backend/src/routes/labAdminRoutes.ts:54` |
| Test Scenario | Newly registered `LABORATORY` user (`Lab 2`) sends `GET /api/laboratory/reports`, `GET /api/laboratory/reports/1`, and `PUT /api/laboratory/reports/1` for a report issued by `Lab 1` (`lab@agrotrace.in`). |

#### How It Was Fixed
Added lab/analyst ownership filters to `GET /api/laboratory/reports` and `GET /api/laboratory/reports/:id`, and enforced ownership validation in `PUT /api/laboratory/reports/:id` before allowing any update to residue values or compliance status.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `Lab 2` authenticates via `requireAuth` and requests `GET /api/laboratory/reports/1` or `PUT /api/laboratory/reports/1`. | `req.user` resolves to `Lab 2` (`role: 'LABORATORY'`). |
| 2 | Handler queries `laboratories` for `userId === req.user.id` and compares `report.analystId !== req.user.id && report.labId !== userLab.id` (`labAdminRoutes.ts:105`, `labAdminRoutes.ts:143`). | Ownership check fails (`Lab 1` owns report `1`). |
| 3 | Express returns HTTP `403 Forbidden` and skips database update (`labAdminRoutes.ts:106`, `labAdminRoutes.ts:144`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - Laboratory analysts can only inspect and update residue reports issued by their own laboratory unless signed in as an `ADMIN`.

### Unauthorized Exporter Batch Registration
#### Summary
| Field | Value |
|---|---|
| Issue Type | Over-Permissive Role Guard on Farm Batch Creation |
| Impact | High |
| Affected File | `backend/src/routes/mrlExportRoutes.ts:334` |
| Test Scenario | Authenticated `EXPORTER` (`exporter@agrotrace.in`) submits `POST /api/batches` with a farmer's `farmId` and `cropId`. |

#### How It Was Fixed
Tightened `requireRole` on `POST /api/batches` from allowing exporters to strictly `requireRole('FARMER', 'ADMIN')`, and filtered `GET /api/batches` for exporters to batches carrying an export destination (`exporterOnly`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `EXPORTER` sends `POST /api/batches` with a valid JWT or `HttpOnly` session cookie. | `requireAuth` populates `req.user.role = 'EXPORTER'`. |
| 2 | `requireRole('FARMER', 'ADMIN')` middleware (`backend/src/middleware/auth.ts:294`, applied at `mrlExportRoutes.ts:334`) checks role membership. | `'EXPORTER'` is not in `['FARMER', 'ADMIN']`. |
| 3 | Middleware immediately returns HTTP `403 Forbidden` before touching the database. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Exporters can review export-authorized batches and generate compliance outputs without creating or altering producer farm batches.

### Laboratory User Reading Farm & Spray Records Directly
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Role Endpoint Access |
| Impact | Medium |
| Affected File | `backend/src/routes/farmRoutes.ts:45`, `backend/src/routes/sprayPhiRoutes.ts:26` |
| Test Scenario | Authenticated `LABORATORY` user requests `GET /api/farms`, `GET /api/farms/1`, `GET /api/sprays`, and `GET /api/batches`. |

#### How It Was Fixed
Added `requireRole('FARMER', 'EXPORTER', 'ADMIN')` to farm and spray endpoints, and applied `maskFarmerIdentity(...).producerDisplay` whenever a `LABORATORY` user fetches `/api/batches` or `/api/batches/:id`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `LABORATORY` requests `GET /api/farms` or `GET /api/sprays`. | `requireAuth` resolves `req.user.role = 'LABORATORY'`. |
| 2 | `requireRole('FARMER', 'EXPORTER', 'ADMIN')` rejects the request at `farmRoutes.ts:45` and `sprayPhiRoutes.ts:26`. | Returns HTTP `403 Forbidden`. |
| 3 | When `LABORATORY` fetches `GET /api/batches` (`mrlExportRoutes.ts:303`), `maskProducerName` masks producer PII via `maskFarmerIdentity` (`mrlExportRoutes.ts:275`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - Laboratory users cannot access private farm plots or farmer spray logs and see only privacy-masked producer labels on batch records.
