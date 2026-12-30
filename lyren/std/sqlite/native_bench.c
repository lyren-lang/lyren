// SQLite C API counterpart of compare_bench.lyr. Each case prints the batch
// size, checksum and elapsed nanoseconds. The Python test checks both streams.
#define _POSIX_C_SOURCE 200809L
#include <inttypes.h>
#include <sqlite3.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static void check(sqlite3 *db, int rc) {
    if (rc != SQLITE_OK) {
        fprintf(stderr, "SQLite error %d: %s\n", rc, sqlite3_errmsg(db));
        exit(1);
    }
}

static sqlite3_stmt *prepare(sqlite3 *db, const char *sql) {
    sqlite3_stmt *stmt = NULL;
    check(db, sqlite3_prepare_v2(db, sql, -1, &stmt, NULL));
    return stmt;
}

static void exec(sqlite3 *db, const char *sql) {
    check(db, sqlite3_exec(db, sql, NULL, NULL, NULL));
}

static void seed(sqlite3 *db, int count, int cold) {
    exec(db, cold
        ? "CREATE TABLE cold(id INTEGER PRIMARY KEY,n INTEGER,grp INTEGER,title TEXT)"
        : "CREATE TABLE t(id INTEGER PRIMARY KEY,n INTEGER,grp INTEGER,title TEXT)");
    sqlite3_stmt *stmt = prepare(db, cold ? "INSERT INTO cold VALUES(?,?,?,?)"
                                          : "INSERT INTO t VALUES(?,?,?,?)");
    exec(db, "BEGIN");
    for (int i = 0; i < count; ++i) {
        char text[32];
        int size = snprintf(text, sizeof text, "note%d", i);
        check(db, sqlite3_bind_int(stmt, 1, i + 1));
        check(db, sqlite3_bind_int(stmt, 2, i * 3));
        check(db, sqlite3_bind_int(stmt, 3, i & 7));
        check(db, sqlite3_bind_text(stmt, 4, text, size, SQLITE_TRANSIENT));
        int rc = sqlite3_step(stmt);
        if (rc != SQLITE_DONE) check(db, rc);
        check(db, sqlite3_reset(stmt));
    }
    check(db, sqlite3_finalize(stmt));
    exec(db, "COMMIT");
}

static uint64_t now(void) {
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC, &t)) {
        perror("clock_gettime");
        exit(1);
    }
    return (uint64_t)t.tv_sec * 1000000000 + t.tv_nsec;
}

enum args { NONE, KEY, MISS, SPAN, CONSTANT };
enum effect { READ, WRITE, ALTER };

struct query {
    const char *name;
    const char *sql;
    int runs;
    enum args args;
    enum effect effect;
};

static uint64_t digest(sqlite3 *db, sqlite3_stmt *stmt, enum effect effect) {
    int width = sqlite3_column_count(stmt);
    uint64_t h = width;
    int rc;
    while ((rc = sqlite3_step(stmt)) == SQLITE_ROW) {
        h = h * 31 + 1;
        for (int i = 0; i < width; ++i) {
            int type = sqlite3_column_type(stmt, i);
            if (type == SQLITE_INTEGER) {
                h = h * 31 + (uint64_t)sqlite3_column_int64(stmt, i);
            } else if (type == SQLITE_TEXT) {
                const unsigned char *s = sqlite3_column_text(stmt, i);
                if (!s) check(db, SQLITE_NOMEM);
                int len = sqlite3_column_bytes(stmt, i);
                h = h * 31 + 2;
                for (int j = 0; j < len; ++j) h = (h ^ s[j]) * UINT64_C(0x100000001b3);
            } else {
                fputs("Unexpected column type\n", stderr);
                exit(1);
            }
        }
    }
    if (rc != SQLITE_DONE) check(db, rc);
    return h * 31 + (effect == WRITE ? sqlite3_changes(db) : 0);
}

static uint64_t run(sqlite3 *db, int n, const struct query *q, sqlite3_stmt *saved) {
    sqlite3_stmt *stmt = saved ? saved : prepare(db, q->sql);
    switch (q->args) {
    case KEY:
        check(db, sqlite3_bind_int64(stmt, 1, n / 2));
        break;
    case MISS:
        check(db, sqlite3_bind_int64(stmt, 1, n + 1));
        break;
    case SPAN:
        check(db, sqlite3_bind_int64(stmt, 1, n / 2 * 3));
        check(db, sqlite3_bind_int64(stmt, 2, n / 2 * 3 + 30));
        break;
    case CONSTANT:
        check(db, sqlite3_bind_int64(stmt, 1, 2));
        check(db, sqlite3_bind_text(stmt, 2, "hello", 5, SQLITE_STATIC));
        break;
    case NONE:
        break;
    }
    uint64_t h = digest(db, stmt, q->effect);
    check(db, saved ? sqlite3_reset(stmt) : sqlite3_finalize(stmt));
    if (q->effect == ALTER) {
        stmt = prepare(db, "ALTER TABLE t DROP score");
        h += digest(db, stmt, ALTER);
        check(db, sqlite3_finalize(stmt));
    }
    return h;
}

static void series(int n, int cold, int reuse) {
    sqlite3 *db = NULL;
    int rc = sqlite3_open(":memory:", &db);
    check(db, rc);
    seed(db, n, 0);
    exec(db, "CREATE INDEX ix_t_n ON t(n)");
    if (cold) seed(db, cold, 1);

    const char *point = "SELECT id,n,title FROM t WHERE id=?";
    const int writes = n == 100 ? 500 : 200;
    const struct query cases[] = {
        {"point", point, 5000, KEY, READ},
        {"constant", "SELECT ?+1 AS n,upper(?) AS t", 5000, CONSTANT, READ},
        {"miss", point, 5000, MISS, READ},
        {"range", "SELECT id,n,title FROM t WHERE n>=? AND n<? ORDER BY n",
            1500, SPAN, READ},
        {"limit", "SELECT id,n,title FROM t ORDER BY id LIMIT 10", 1500, NONE, READ},
        {"aggregate", "SELECT sum(n),count(*) FROM t", 200000 / n, NONE, READ},
        {"bounds", "SELECT count(*),sum(n),min(id),max(id) FROM t",
            100000 / n, NONE, READ},
        {"groups", "SELECT grp,sum(n),count(*) FROM t GROUP BY grp ORDER BY grp",
            20000 / n, NONE, READ},
        {"scan", "SELECT id,n,title FROM t ORDER BY id", 50000 / n, NONE, READ},
        {"update", "UPDATE t SET n=n+1 WHERE id=?", writes, KEY, WRITE},
        {"check", point, 0, KEY, READ},
        {"returning", "UPDATE t SET n=n+1 WHERE id=? RETURNING id,n,title",
            writes, KEY, WRITE},
        {"replace", "REPLACE INTO t VALUES(?,1,0,'new') RETURNING id,n,title",
            writes, KEY, WRITE},
        {"alter", "ALTER TABLE t ADD score INT DEFAULT 3", 20, NONE, ALTER},
        {"final", "SELECT * FROM t ORDER BY id", 0, NONE, READ},
    };
    for (size_t i = 0; i < sizeof cases / sizeof cases[0]; ++i) {
        const struct query *q = &cases[i];
        if (cold && strcmp(q->name, "point") && strcmp(q->name, "update") &&
            strcmp(q->name, "check")) continue;
        if (reuse && q->effect == ALTER) continue;
        sqlite3_stmt *saved = reuse && q->runs ? prepare(db, q->sql) : NULL;
        for (int round = 0; round < (q->runs ? 10 : 1); ++round) {
            uint64_t sum = 0, start = now();
            for (int j = 0; j < (q->runs ? q->runs : 1); ++j)
                sum = sum * 31 + run(db, n, q, saved);
            uint64_t elapsed = now() - start;
            printf("%d %d %s %s %d %" PRIu64 " %" PRIu64 "\n",
                   n, cold, reuse ? "reuse" : "fresh", q->name,
                   q->runs ? q->runs : 1, sum, q->runs ? elapsed : 0);
        }
        check(db, sqlite3_finalize(saved));
    }
    check(db, sqlite3_close(db));
}

int main(int argc, char **argv) {
    const char *source = sqlite3_sourceid();
    const char *prefix = "bsqlite-compat ";
    int blood = strncmp(source, prefix, strlen(prefix)) == 0;
    int expected = argc == 2 && strcmp(argv[1], "--bsqlite") == 0;
    if (argc != 1 && !expected) {
        fputs("Usage: native_bench [--bsqlite]\n", stderr);
        return 1;
    }
    if (blood != expected) {
        fprintf(stderr, "Unexpected SQLite library: %s\n", source);
        return 1;
    }
    fprintf(stderr, "%s %s\n", blood ? "bsqlite" : "SQLite", sqlite3_libversion());
    const int rows[] = {100, 1000, 5000, 100};
    for (int i = 0; i < 4; ++i) {
        series(rows[i], i == 3 ? 5000 : 0, 0);
        series(rows[i], i == 3 ? 5000 : 0, 1);
    }
    return 0;
}
