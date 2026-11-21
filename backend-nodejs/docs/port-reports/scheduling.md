# Scheduling group port – details

## Files (src/modules/scheduling/)
- scheduling.module.ts (4 controllers, 4 providers)
- showtime/{admin-showtime.controller.ts, user-showtime.controller.ts, showtime.service.ts, dto/showtime.dto.ts}
- ticket-price/{ticket-price.controller.ts, ticket-price.service.ts}
- dashboard/{dashboard.controller.ts, dashboard.service.ts, dto/revenue.dto.ts}
- ticket-cleanup/ticket-cleanup.service.ts
- common/{jackson.ts (Jackson-like body binding), java-time.ts (LocalTime/YearMonth/LocalDate parse with JDK messages),
  java-support.ts (Spring getPage, HashMap order, equalsIgnoreCase, Hibernate SQL error messages), pipes.ts (StrictLocalDatePipe)}

## Endpoints
- POST/GET /api/admin/showtimes, GET /api/admin/showtimes/rooms/{roomId}, PUT/DELETE /api/admin/showtimes/{id}
- GET /api/showtimes/cinema/{cinemaId}, /detail/{id}, /grouped, /grouped/{movieId}
- POST/GET /api/admin/ticket-prices, PUT/DELETE /api/admin/ticket-prices/{id}, GET /api/admin/ticket-prices/calculate
- GET /api/admin/dashboard/{revenue, new-users-count, tickets-count, revenue-range, movies-revenue, cinemas-revenue, revenue-range-list}
- Job: TicketCleanupService – @Interval(60000) + one run at bootstrap (= @Scheduled(fixedRate=60000), no initial delay);
  UPDATE tickets SET status='EXPIRED' WHERE status='PENDING' AND created_at < now-5min; logs "[Scheduler] Successfully expired N unpaid pending tickets."

## Parity runs (Java 8081 vs Node 8084, status + normalized JSON, createdAt/updatedAt masked)
- cases_read.json 98/98, cases_write.json 73/73, cases_hash.json 9/9, cases_hash2.json 48/48 (24 month ranges x2), FK delete 1/1.
- Covered: paging (page<1, size<=0, beyond range), filters, bad UUID/int/date/enum params (401), all create/update validation
  orders + messages, NPE paths (null releaseDate/duration/selectedFormats), DB errors (numeric overflow, not-null, FK) in Hibernate
  message format, Jackson quirks (Z suffix, int arrays, string numbers, "" -> null, enum ordinals, unknown keys, null/[]/empty/
  text-plain bodies), LocalTime.parse / YearMonth.parse error messages, duplicate price match, revenue NPE, group-by count paging.
- Scheduler verified: node expired a PENDING ticket in its tick window (log line printed, updated_at untouched).
- Remaining risk: dashboard report endpoints have no ORDER BY in Java -> order = PostgreSQL plan. movies/cinemas reports use
  Hibernate-identical SQL (no ORDER BY, same paging clause); revenue-range-list rows use explicit ORDER BY c.name, t.created_at
  (what Java's sorted GroupAggregate returned). If PG chooses another plan for Java the order can diverge.
- Response timestamps: Java echoes nanosecond LocalDateTime.now() in create/update responses; node has ms precision (masked).

## JAVA-PARITY quirks
- ShowtimeService.java:88-96 + Showtime.java calculateEndTime: create checks overlap with duration+15, stores duration+20.
- ShowtimeService.java:189-192: date.atTime(LocalTime.MAX) is rounded by pgjdbc to next-day 00:00:00 -> showtime at next midnight included (verified).
- ShowtimeService.java:73/77/88/137/141/151/247 + :198-202: JDK helpful NPE messages / "element cannot be mapped to a null key" reproduced.
- ShowtimeService.java:132-135: findById(null) -> "Update error: The given id must not be null".
- ShowtimeRepository.java:41-44: LIKE without escaping, "" matches all.
- TicketPriceController.java:28/72: entity bound from body: "id" on POST => merge (existing row overwritten incl. createdAt; unknown id ->
  "Row was updated or deleted by another transaction ... [TicketPrice#id]"). Echoed values are request values (12.345, 08:00:00.123456789).
- TicketPriceController.java:109: LocalTime.parse messages (STRICT: 24:00 invalid, minute checked before hour, "10:00:00." accepted).
- TicketPriceRepository: multiple matches -> "Query did not return a unique result: N results were returned".
- DashboardService.java:35/85/96/113: CANCELLED tickets counted as revenue (revenue-range :72 counts only BOOKED).
- DashboardService.java:46/57/70/110: end bound 23:59:59 (last fractional second excluded).
- DashboardService.java:102-103: YearMonth.parse messages, incl. "Unable to obtain YearMonth ... {MonthOfYear=13, Year=2025},ISO ..." (map order observed on this JVM).
- DashboardService.java:115-125: result order = HashMap (computeIfAbsent: lazy resize, head insertion in bins) iteration order; null SUM -> NPE "Cannot read field \"intCompact\" because \"augend\" is null".
- TicketRepository.java:74-95 (Spring Data count for GROUP BY @Query): exactly one group => totalItems = ticket count of that group.
- TicketCleanupService.java: threshold now-5min (comment says 15); bulk JPQL update leaves updated_at untouched.

## Shared-code issues (worked around locally, not edited)
1. PORTING.md says `@Param('id', UuidPipe)` but passing the class makes Nest DI fail ("can't resolve dependencies of the UuidPipe (?)",
   the constructor's `required = true` param) -> app does not boot. Use `new UuidPipe()`. (account/user + account/booking controllers still pass the class.)
2. common/pipes LocalDatePipe only regex-checks: "2026-13-01" reaches the DB (500 instead of Java's 401). I use StrictLocalDatePipe.
3. tsconfig has incremental: true; `tsc --outDir <dir>` reuses the shared tsconfig.tsbuildinfo and emits only changed files ->
   incomplete dist. Build with `--incremental false`.
4. Another agent's cleanup deleted ALL rows in `tickets` (incl. my ZZ_TEST fixtures) mid-run; I re-inserted mine and re-ran.
