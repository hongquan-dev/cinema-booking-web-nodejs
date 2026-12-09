# Porting guide: backend-spring-boot → backend-nodejs (NestJS)

Goal: **same HTTP contract as the Java backend** — same routes, status codes, JSON keys and
values, same business rules, same DB (`cinema_booking_db`, schema owned by Java/Hibernate),
interchangeable JWTs. The frontend must work unchanged against either backend.

Java source: `../backend-spring-boot/src/main/java/com/example/cinema_booking_backend/`

## Layout

```
src/
  main.ts, app.module.ts, core.module.ts, config.ts   # bootstrap (shared)
  common/      local-date-time.ts, db-columns.ts, response-entity.ts, errors.ts,
               pipes.ts, page.ts, storage.service.ts, mail.service.ts   (shared)
  entities/    TypeORM entities = JPA entities, enums.ts                    (shared)
  auth/        jwt.util.ts, security.middleware.ts, current-user.decorator.ts (shared)
  modules/
    catalog/     cinemas, rooms+seats, movies (admin+user), posts, movie-show-dates
    scheduling/  showtimes (admin+user), ticket prices, dashboard, ticket cleanup job
    account/     auth, users, bookings, payment (VNPay), chatbot
```
One folder per Java feature, e.g. `modules/catalog/cinema/{cinema.controller.ts,cinema.service.ts}`,
registered in the group module (`catalog.module.ts`, ...). DTOs next to the feature (`dto/*.ts`).

## Java → Node mapping

| Java | Node |
|---|---|
| `@RestController @RequestMapping("/api/x")` | `@Controller('api/x')` |
| `ResponseEntity.ok(body)` / `.status(HttpStatus.CREATED).body(b)` / `.badRequest().body(b)` | `ResponseEntity.ok(body)` / `ResponseEntity.status(201, b)` / `ResponseEntity.badRequest(b)` from `common/response-entity` |
| `new HashMap<>(); response.put(k, v)` | plain object `{ k: v }` (key order does not matter) |
| `@PathVariable UUID id` | `@Param('id', new UuidPipe()) id: string` |
| `@RequestParam(defaultValue = "1") int page` | `@Query('page', new IntPipe(1)) page: number` |
| `@RequestParam(required = false) String s` | `@Query('s', new OptionalPipe()) s: string \| null` |
| `@RequestParam LocalDate d` | `@Query('d', new LocalDatePipe()) d: string` |
| `@RequestBody Foo foo` | `@Body() body: any` then bind fields like Jackson (unknown keys ignored) |
| `Authentication auth` / `Principal` / `@AuthenticationPrincipal User` / `SecurityContextHolder` | `@CurrentUser() user: User \| null` (`auth.getName()` = `user.username`) |
| `@Autowired XRepository` | `@InjectRepository(X) private readonly xRepository: Repository<X>` (all entities are registered globally in `CoreModule`) |
| `Cloudinary` bean | **Đã thay bằng MinIO** (khác bản Java): `StorageService` (`upload(buffer, folder)` -> `{url, key}`, `remove(key)`, `keyFromUrl(url, folder)`) |
| `JavaMailSender` | `MailService.sendHtml(to, subject, html)` |
| `JwtUtil` | `JwtUtil` (`auth/jwt.util.ts`) |
| `PasswordEncoder` (BCrypt) | `bcryptjs`: `hashSync(raw, 10)`, `compareSync(raw, hash)` |
| `RestTemplate` | global `fetch` |
| `@Scheduled(fixedRate/cron)` | `@nestjs/schedule` `@Interval(ms)` / `@Cron(expr)` (Spring cron has 6 fields, so does Nest) |
| `@Transactional` with locking / multi-step writes | `dataSource.transaction(async (m) => ...)`, `@Lock(PESSIMISTIC_WRITE)` → `.setLock('pessimistic_write')` |
| `Page<T>` / `PageRequest.of(p, s)` | `common/page.ts` (`PageRequest.of` throws the same messages) |

### Errors
* `throw new RuntimeException("msg")` / `IllegalArgumentException` → `throw new Error('msg')` (keep messages **identical**, the frontend shows them).
* `catch (RuntimeException e) {A} catch (Exception e) {B}` → `catch (e) { if (isRuntimeException(e)) {A} else {B} }`.
  Only `CheckedException` (IOException, MessagingException, ...) goes to B.
* `e.getMessage()` → `messageOf(e)` (null → string concatenation prints `"null"`, same as Java).
* `AuthException(msg, status)` → `common/errors.ts`.
* **Anything not caught by the controller → just let it throw.** In the Java app every such case
  (uncaught exception, bad UUID/int param, missing required param, malformed JSON, unknown route,
  upload too large) ends as **401 with an empty body** (Spring's `/error` dispatch is blocked by
  Spring Security). `SpringErrorFilter` reproduces that.

### JSON (Jackson) rules
* Entities already serialize like Jackson (`toJSON`), including nested EAGER relations and
  `User` → `verified`, `authorities`, `accountNonExpired`, ... **Make sure eager relations are loaded**
  (`find*` loads them; QueryBuilder does NOT — add `leftJoinAndSelect` for every level:
  room.cinema, seat.room.cinema, showtime.movie, showtime.room.cinema, ticket.showtime..., ticket.seat..., ticket.user).
* Nulls are printed, never omitted: always set DTO fields explicitly (`null`, not `undefined`).
* Property names come from getters: `getFoo()` → `foo`; primitive `boolean isFoo()` → `foo`;
  Lombok `@Data` on `boolean isFoo` → getter `isFoo()` → **`foo`**; on `Boolean isFoo` → `getIsFoo()` → `isFoo`.
  `@JsonProperty` overrides.
* `LocalDateTime` → `"2026-11-21T08:29:12.955123"`, `LocalDate` → `"2026-11-21"`, `LocalTime` → `"08:00:00"`
  — kept as strings end to end (`common/local-date-time.ts`; never use JS `Date` for these).
  `now()` = server local time zone, same as the JVM.
* `BigDecimal`/`Long` → JS number (numeric/int8 come back from pg as numbers).
* A `String` body is sent as `text/plain` automatically by `ResponseEntityInterceptor`.

### Database
* `synchronize: false` — never change the schema. Column names = Hibernate snake_case (see entities).
* JPQL / derived queries → TypeORM `find*`/QueryBuilder; native queries → `repo.query(sql, [$1...])`.
* Spring Data `findAll()` has no ORDER BY — don't add one unless Java has it.
* `deleteBy...` derived deletes load then remove each entity; `@Modifying @Query` deletes are a single statement.
* `save()` on a loaded entity fires `@BeforeUpdate` (= `@PreUpdate`). `repo.update()` does NOT.

### Building / testing
* Test builds to another directory: `npx tsc -p tsconfig.json --incremental false --outDir <dir>`
 .

### Quirks
Reproduce Java behaviour faithfully, including odd/buggy behaviour, and mark it with a
`// JAVA-PARITY:` comment explaining it.
