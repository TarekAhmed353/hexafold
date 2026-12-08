#include "common.h"
#include "json.h"

#define MAX_DEPTH 512

static char *buf;
static size_t len, cap;
static int has_items[MAX_DEPTH];
static int depth;
static int after_key;

static void put(const char *s, size_t n)
{
    if (len + n + 1 > cap) {
        while (len + n + 1 > cap) cap = cap ? cap * 2 : 65536;
        buf = xrealloc(buf, cap);
    }
    memcpy(buf + len, s, n);
    len += n;
    buf[len] = '\0';
}

static void puts_raw(const char *s)
{
    put(s, strlen(s));
}

static void before_value(void)
{
    if (after_key) {
        after_key = 0;
        return;
    }
    if (depth > 0) {
        if (has_items[depth]) puts_raw(",");
        has_items[depth] = 1;
    }
}

static void put_escaped(const char *s)
{
    puts_raw("\"");
    if (s) {
        for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
            char tmp[8];
            switch (*p) {
            case '"': puts_raw("\\\""); break;
            case '\\': puts_raw("\\\\"); break;
            case '\n': puts_raw("\\n"); break;
            case '\r': puts_raw("\\r"); break;
            case '\t': puts_raw("\\t"); break;
            case '\b': puts_raw("\\b"); break;
            case '\f': puts_raw("\\f"); break;
            default:
                if (*p < 0x20 || *p == 0x7f) {
                    snprintf(tmp, sizeof tmp, "\\u%04x", *p);
                    puts_raw(tmp);
                } else {
                    put((const char *)p, 1);
                }
            }
        }
    }
    puts_raw("\"");
}

static void open_container(const char *bracket)
{
    before_value();
    puts_raw(bracket);
    if (depth < MAX_DEPTH - 1) depth++;
    has_items[depth] = 0;
}

static void close_container(const char *bracket)
{
    puts_raw(bracket);
    if (depth > 0) depth--;
}

void json_begin_object(void) { open_container("{"); }
void json_end_object(void) { close_container("}"); }
void json_begin_array(void) { open_container("["); }
void json_end_array(void) { close_container("]"); }

void json_key(const char *key)
{
    before_value();
    put_escaped(key);
    puts_raw(":");
    after_key = 1;
}

void json_string(const char *value)
{
    before_value();
    if (value) put_escaped(value);
    else puts_raw("null");
}

void json_int(long value)
{
    char tmp[32];
    before_value();
    snprintf(tmp, sizeof tmp, "%ld", value);
    puts_raw(tmp);
}

void json_bool(int value)
{
    before_value();
    puts_raw(value ? "true" : "false");
}

void json_null(void)
{
    before_value();
    puts_raw("null");
}

void json_kv_string(const char *key, const char *value)
{
    json_key(key);
    json_string(value);
}

void json_kv_int(const char *key, long value)
{
    json_key(key);
    json_int(value);
}

void json_kv_bool(const char *key, int value)
{
    json_key(key);
    json_bool(value);
}

void json_flush(void)
{
    if (buf) fwrite(buf, 1, len, stdout);
    fputc('\n', stdout);
    fflush(stdout);
}
