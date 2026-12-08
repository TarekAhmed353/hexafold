#include "common.h"

Language g_lang = LANG_C;

void *xmalloc(size_t n)
{
    void *p = calloc(1, n ? n : 1);
    if (!p) {
        fprintf(stderr, "out of memory\n");
        exit(1);
    }
    return p;
}

void *xrealloc(void *p, size_t n)
{
    void *q = realloc(p, n ? n : 1);
    if (!q) {
        fprintf(stderr, "out of memory\n");
        exit(1);
    }
    return q;
}

char *xstrdup(const char *s)
{
    if (!s) return NULL;
    size_t n = strlen(s);
    char *d = xmalloc(n + 1);
    memcpy(d, s, n + 1);
    return d;
}

char *str_vprintf(const char *fmt, va_list ap)
{
    va_list copy;
    va_copy(copy, ap);
    int n = vsnprintf(NULL, 0, fmt, copy);
    va_end(copy);
    if (n < 0) return xstrdup("");
    char *buf = xmalloc((size_t)n + 1);
    vsnprintf(buf, (size_t)n + 1, fmt, ap);
    return buf;
}

char *str_printf(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    char *s = str_vprintf(fmt, ap);
    va_end(ap);
    return s;
}

void errors_add(ErrorList *list, int line, const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    char *msg = str_vprintf(fmt, ap);
    va_end(ap);
    for (int i = 0; i < list->count; i++) {
        if (list->items[i].line == line && strcmp(list->items[i].message, msg) == 0) {
            free(msg);
            return;
        }
    }
    if (list->count == list->cap) {
        list->cap = list->cap ? list->cap * 2 : 8;
        list->items = xrealloc(list->items, sizeof(Error) * (size_t)list->cap);
    }
    list->items[list->count].line = line;
    list->items[list->count].message = msg;
    list->count++;
}

void strlist_add(StrList *list, const char *s)
{
    if (list->count == list->cap) {
        list->cap = list->cap ? list->cap * 2 : 16;
        list->items = xrealloc(list->items, sizeof(char *) * (size_t)list->cap);
    }
    list->items[list->count++] = xstrdup(s);
}

int strlist_index(StrList *list, const char *s)
{
    for (int i = 0; i < list->count; i++)
        if (strcmp(list->items[i], s) == 0) return i;
    return -1;
}

const char *lang_name(Language lang)
{
    switch (lang) {
    case LANG_CPP: return "cpp";
    case LANG_JAVA: return "java";
    default: return "c";
    }
}
