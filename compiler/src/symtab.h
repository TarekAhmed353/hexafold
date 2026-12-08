#ifndef SYMTAB_H
#define SYMTAB_H

#include "common.h"

typedef struct Symbol {
    char *name;
    char *type;
    char *kind;
    char *scope;
    int depth;
    int line;
    char *ir_name;
    char *func;
    int param_count;
    char **param_types;
    int is_global;
} Symbol;

typedef struct Scope {
    char *name;
    int depth;
    Symbol **symbols;
    int count;
    int cap;
    struct Scope *parent;
} Scope;

typedef struct {
    Symbol **items;
    int count;
    int cap;
} SymbolList;

extern SymbolList g_symbols;

void symtab_init(void);
Scope *symtab_current(void);
void symtab_push(const char *name);
void symtab_pop(void);
Symbol *symtab_lookup(const char *name);
Symbol *symtab_lookup_current(const char *name);
Symbol *symtab_declare(const char *name, const char *type, const char *kind, int line);

#endif
