#ifndef COMMON_H
#define COMMON_H

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>

typedef enum { LANG_C, LANG_CPP, LANG_JAVA } Language;

typedef struct {
    int line;
    char *message;
} Error;

typedef struct {
    Error *items;
    int count;
    int cap;
} ErrorList;

typedef struct {
    char **items;
    int count;
    int cap;
} StrList;

extern Language g_lang;

void *xmalloc(size_t n);
void *xrealloc(void *p, size_t n);
char *xstrdup(const char *s);
char *str_printf(const char *fmt, ...);
char *str_vprintf(const char *fmt, va_list ap);

void errors_add(ErrorList *list, int line, const char *fmt, ...);
void strlist_add(StrList *list, const char *s);
int strlist_index(StrList *list, const char *s);

const char *lang_name(Language lang);

#endif
