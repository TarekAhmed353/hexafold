#include "common.h"
#include "tokens.h"
#include "ast.h"
#include "symtab.h"
#include "semantic.h"
#include "tac.h"
#include "optimizer.h"
#include "codegen.h"
#include "json.h"
#include "parser.tab.h"

extern FILE *yyin;
extern ErrorList g_syntax_errors;
int yylex(void);

typedef enum { ST_PASSED, ST_FAILED, ST_SKIPPED } Status;

static const char *status_name(Status s)
{
    return s == ST_PASSED ? "passed" : s == ST_FAILED ? "failed" : "skipped";
}

static void write_errors(const ErrorList *list)
{
    json_key("errors");
    json_begin_array();
    for (int i = 0; i < list->count; i++) {
        json_begin_object();
        json_kv_int("line", list->items[i].line);
        json_kv_string("message", list->items[i].message);
        json_end_object();
    }
    json_end_array();
}

static void write_strings(const char *key, const StrList *list)
{
    json_key(key);
    json_begin_array();
    for (int i = 0; i < list->count; i++) json_string(list->items[i]);
    json_end_array();
}

static void tac_lines(const TacList *list, StrList *out)
{
    for (int i = 0; i < list->count; i++) {
        char *s = tac_to_string(&list->items[i]);
        int indent = list->items[i].kind != T_FUNC && list->items[i].kind != T_ENDFUNC
                  && list->items[i].kind != T_LABEL && list->items[i].kind != T_GLOBAL;
        char *line = str_printf("%s%s", indent ? "    " : "", s);
        strlist_add(out, line);
        free(line);
        free(s);
    }
}

static void fail_usage(const char *message)
{
    json_begin_object();
    json_kv_bool("success", 0);
    json_kv_string("error", message);
    json_end_object();
    json_flush();
}

static int compare_errors(const void *a, const void *b)
{
    const Error *x = a, *y = b;
    return x->line - y->line;
}

int main(int argc, char **argv)
{
    const char *path = NULL;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--lang") && i + 1 < argc) {
            const char *l = argv[++i];
            if (!strcmp(l, "c")) g_lang = LANG_C;
            else if (!strcmp(l, "cpp") || !strcmp(l, "c++")) g_lang = LANG_CPP;
            else if (!strcmp(l, "java")) g_lang = LANG_JAVA;
            else {
                fail_usage("Unknown language, use c, cpp or java");
                return 0;
            }
        } else if (!strcmp(argv[i], "--json")) {
        } else {
            path = argv[i];
        }
    }
    if (!path) {
        fail_usage("Usage: hexc --lang c|cpp|java --json <file>");
        return 0;
    }
    yyin = fopen(path, "rb");
    if (!yyin) {
        fail_usage("Cannot open input file");
        return 0;
    }

    Status st_lex, st_syn = ST_SKIPPED, st_sem = ST_SKIPPED, st_ir = ST_SKIPPED, st_opt = ST_SKIPPED, st_gen = ST_SKIPPED;

    while (yylex() != 0) {
    }
    fclose(yyin);
    st_lex = g_lex_errors.count ? ST_FAILED : ST_PASSED;

    if (st_lex == ST_PASSED) {
        yyparse();
        st_syn = (g_syntax_errors.count || !ast_root) ? ST_FAILED : ST_PASSED;
        if (st_syn == ST_FAILED && g_syntax_errors.count == 0)
            errors_add(&g_syntax_errors, 1, "Could not parse the program");
    }

    if (st_syn == ST_PASSED) {
        semantic_check(ast_root);
        st_sem = g_semantic_errors.count ? ST_FAILED : ST_PASSED;
        qsort(g_semantic_errors.items, (size_t)g_semantic_errors.count, sizeof(Error), compare_errors);
    }

    TacList optimized = {0};
    if (st_sem == ST_PASSED) {
        tac_generate(ast_root);
        st_ir = ST_PASSED;
        optimized = optimize(&g_tac);
        st_opt = ST_PASSED;
        codegen(&optimized);
        st_gen = ST_PASSED;
    }

    json_begin_object();
    json_kv_bool("success", st_gen == ST_PASSED);
    json_kv_string("language", lang_name(g_lang));
    json_key("phases");
    json_begin_object();

    json_key("lexical");
    json_begin_object();
    json_kv_string("status", status_name(st_lex));
    json_key("tokens");
    json_begin_array();
    for (int i = 0; i < g_tokens.count; i++) {
        Token *t = &g_tokens.items[i];
        json_begin_object();
        json_kv_int("index", t->index);
        json_kv_int("line", t->line);
        json_kv_int("col", t->col);
        json_kv_string("type", token_type_name(t->type));
        json_kv_string("lexeme", t->lexeme);
        json_end_object();
    }
    json_end_array();
    write_errors(&g_lex_errors);
    json_end_object();

    json_key("syntax");
    json_begin_object();
    json_kv_string("status", status_name(st_syn));
    json_key("tree");
    if (st_syn != ST_SKIPPED) ast_to_json(ast_root);
    else json_null();
    write_errors(&g_syntax_errors);
    json_end_object();

    json_key("semantic");
    json_begin_object();
    json_kv_string("status", status_name(st_sem));
    json_key("symbols");
    json_begin_array();
    for (int i = 0; i < g_symbols.count; i++) {
        Symbol *s = g_symbols.items[i];
        json_begin_object();
        json_kv_string("name", s->name);
        json_kv_string("type", s->type);
        json_kv_string("kind", s->kind);
        json_kv_string("scope", s->scope);
        json_kv_int("depth", s->depth);
        json_kv_int("line", s->line);
        json_end_object();
    }
    json_end_array();
    write_errors(&g_semantic_errors);
    json_end_object();

    StrList before = {0}, after = {0};
    tac_lines(&g_tac, &before);
    tac_lines(&optimized, &after);

    json_key("intermediate");
    json_begin_object();
    json_kv_string("status", status_name(st_ir));
    write_strings("tac", &before);
    json_key("quads");
    json_begin_array();
    for (int i = 0; i < g_tac.count; i++) {
        const char *op, *a1, *a2, *res;
        tac_quad(&g_tac.items[i], &op, &a1, &a2, &res);
        json_begin_object();
        json_kv_string("op", op);
        json_kv_string("arg1", a1);
        json_kv_string("arg2", a2);
        json_kv_string("result", res);
        json_end_object();
    }
    json_end_array();
    json_end_object();

    json_key("optimization");
    json_begin_object();
    json_kv_string("status", status_name(st_opt));
    write_strings("before", &before);
    write_strings("after", &after);
    write_strings("changes", &g_opt_changes);
    json_end_object();

    json_key("codegen");
    json_begin_object();
    json_kv_string("status", status_name(st_gen));
    write_strings("asm", &g_asm);
    json_end_object();

    json_end_object();
    json_end_object();
    json_flush();
    return 0;
}
