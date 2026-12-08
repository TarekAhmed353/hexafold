#include "symtab.h"

SymbolList g_symbols;

static Scope *current;

void symtab_init(void)
{
    current = NULL;
    symtab_push("global");
}

Scope *symtab_current(void)
{
    return current;
}

void symtab_push(const char *name)
{
    Scope *s = xmalloc(sizeof(Scope));
    s->parent = current;
    s->depth = current ? current->depth + 1 : 0;
    s->name = xstrdup(name ? name : (current ? current->name : "global"));
    current = s;
}

void symtab_pop(void)
{
    if (current && current->parent) current = current->parent;
}

Symbol *symtab_lookup_current(const char *name)
{
    if (!current) return NULL;
    for (int i = 0; i < current->count; i++)
        if (strcmp(current->symbols[i]->name, name) == 0) return current->symbols[i];
    return NULL;
}

Symbol *symtab_lookup(const char *name)
{
    for (Scope *s = current; s; s = s->parent) {
        for (int i = 0; i < s->count; i++)
            if (strcmp(s->symbols[i]->name, name) == 0) return s->symbols[i];
    }
    return NULL;
}

Symbol *symtab_declare(const char *name, const char *type, const char *kind, int line)
{
    Symbol *sym = xmalloc(sizeof(Symbol));
    sym->name = xstrdup(name);
    sym->type = xstrdup(type);
    sym->kind = xstrdup(kind);
    sym->scope = xstrdup(current->name);
    sym->depth = current->depth;
    sym->line = line;
    sym->ir_name = xstrdup(name);
    sym->is_global = current->parent == NULL;

    if (current->count == current->cap) {
        current->cap = current->cap ? current->cap * 2 : 8;
        current->symbols = xrealloc(current->symbols, sizeof(Symbol *) * (size_t)current->cap);
    }
    current->symbols[current->count++] = sym;

    if (g_symbols.count == g_symbols.cap) {
        g_symbols.cap = g_symbols.cap ? g_symbols.cap * 2 : 32;
        g_symbols.items = xrealloc(g_symbols.items, sizeof(Symbol *) * (size_t)g_symbols.cap);
    }
    g_symbols.items[g_symbols.count++] = sym;
    return sym;
}
