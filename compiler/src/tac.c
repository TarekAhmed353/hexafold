#include "tac.h"
#include "semantic.h"
#include <ctype.h>

TacList g_tac;
VarTable g_vars;

static int temp_count;
static int label_count;
static const char *current_func;

#define MAX_LOOPS 128
static const char *break_labels[MAX_LOOPS];
static const char *continue_labels[MAX_LOOPS];
static int loop_top;

void tac_push(TacList *list, Tac t)
{
    if (list->count == list->cap) {
        list->cap = list->cap ? list->cap * 2 : 64;
        list->items = xrealloc(list->items, sizeof(Tac) * (size_t)list->cap);
    }
    list->items[list->count++] = t;
}

TacList tac_copy(const TacList *list)
{
    TacList out = {0};
    for (int i = 0; i < list->count; i++) {
        Tac t = list->items[i];
        t.op = xstrdup(t.op);
        t.res = xstrdup(t.res);
        t.a1 = xstrdup(t.a1);
        t.a2 = xstrdup(t.a2);
        t.type = xstrdup(t.type);
        tac_push(&out, t);
    }
    return out;
}

void var_add(const char *func, const char *name, const char *type, int is_param)
{
    for (int i = 0; i < g_vars.count; i++) {
        VarInfo *v = &g_vars.items[i];
        int same_func = (!func && !v->func) || (func && v->func && !strcmp(func, v->func));
        if (same_func && !strcmp(v->name, name)) return;
    }
    if (g_vars.count == g_vars.cap) {
        g_vars.cap = g_vars.cap ? g_vars.cap * 2 : 64;
        g_vars.items = xrealloc(g_vars.items, sizeof(VarInfo) * (size_t)g_vars.cap);
    }
    VarInfo *v = &g_vars.items[g_vars.count++];
    v->func = xstrdup(func);
    v->name = xstrdup(name);
    v->type = xstrdup(type);
    v->is_param = is_param;
}

const char *var_type(const char *func, const char *name)
{
    if (func) {
        for (int i = 0; i < g_vars.count; i++) {
            VarInfo *v = &g_vars.items[i];
            if (v->func && !strcmp(v->func, func) && !strcmp(v->name, name)) return v->type;
        }
    }
    for (int i = 0; i < g_vars.count; i++) {
        VarInfo *v = &g_vars.items[i];
        if (!v->func && !strcmp(v->name, name)) return v->type;
    }
    return NULL;
}

int is_temp(const char *s)
{
    if (!s || s[0] != 't' || !s[1]) return 0;
    for (const char *p = s + 1; *p; p++)
        if (!isdigit((unsigned char)*p)) return 0;
    return 1;
}

static int char_literal_value(const char *s, long *out)
{
    size_t n = strlen(s);
    if (n < 3 || s[0] != '\'' || s[n - 1] != '\'') return 0;
    if (s[1] != '\\') {
        *out = (unsigned char)s[1];
        return 1;
    }
    switch (s[2]) {
    case 'n': *out = 10; break;
    case 't': *out = 9; break;
    case 'r': *out = 13; break;
    case '0': *out = 0; break;
    case '\\': *out = 92; break;
    case '\'': *out = 39; break;
    case '"': *out = 34; break;
    default: *out = (unsigned char)s[2]; break;
    }
    return 1;
}

int const_value(const char *s, int *is_float, long *ival, double *dval)
{
    if (!s || !*s) return 0;
    long cv;
    if (s[0] == '\'') {
        if (!char_literal_value(s, &cv)) return 0;
        *is_float = 0;
        *ival = cv;
        *dval = (double)cv;
        return 1;
    }
    const char *p = s;
    if (*p == '-') p++;
    if (p[0] == '0' && (p[1] == 'x' || p[1] == 'X') && isxdigit((unsigned char)p[2])) {
        for (const char *q = p + 2; *q; q++)
            if (!isxdigit((unsigned char)*q)) return 0;
        *is_float = 0;
        *ival = strtol(s, NULL, 16);
        *dval = (double)*ival;
        return 1;
    }
    if (!isdigit((unsigned char)*p) && *p != '.') return 0;
    int saw_float = 0;
    for (const char *q = p; *q; q++) {
        if (*q == '.' || *q == 'e' || *q == 'E') saw_float = 1;
        else if (!isdigit((unsigned char)*q) && *q != '+' && *q != '-') return 0;
    }
    *is_float = saw_float;
    *dval = strtod(s, NULL);
    *ival = saw_float ? (long)*dval : strtol(s, NULL, 10);
    return 1;
}

int is_constant(const char *s)
{
    int f;
    long i;
    double d;
    return const_value(s, &f, &i, &d);
}

static const char *ir_type(const char *t)
{
    t = type_norm(t);
    if (!strcmp(t, "float")) return "double";
    return t;
}

static char *new_temp(const char *type)
{
    char *name = str_printf("t%d", ++temp_count);
    var_add(current_func, name, ir_type(type), 0);
    return name;
}

static char *new_label(void)
{
    return str_printf("L%d", ++label_count);
}

static void emit(TacKind kind, const char *op, const char *res, const char *a1, const char *a2, const char *type)
{
    Tac t = {0};
    t.kind = kind;
    t.op = xstrdup(op);
    t.res = xstrdup(res);
    t.a1 = xstrdup(a1);
    t.a2 = xstrdup(a2);
    t.type = xstrdup(type);
    tac_push(&g_tac, t);
}

static char *literal_text(Node *e)
{
    switch (e->kind) {
    case N_FLOAT: {
        char *s = xstrdup(e->text);
        size_t n = strlen(s);
        if (n && (s[n - 1] == 'f' || s[n - 1] == 'F')) s[--n] = '\0';
        if (s[0] == '.') {
            char *t = str_printf("0%s", s);
            free(s);
            s = t;
        }
        if (n && s[strlen(s) - 1] == '.') {
            char *t = str_printf("%s0", s);
            free(s);
            s = t;
        }
        return s;
    }
    case N_BOOL:
        return xstrdup(strcmp(e->text, "true") == 0 ? "1" : "0");
    default:
        return xstrdup(e->text);
    }
}

static char *gen_expr(Node *e);

static char *gen_call(Node *e, int want_result)
{
    Node *args = e->count ? e->children[0] : NULL;
    int argc = args ? args->count : 0;
    char **vals = xmalloc(sizeof(char *) * (size_t)(argc + 1));
    for (int i = 0; i < argc; i++) vals[i] = gen_expr(args->children[i]);
    for (int i = 0; i < argc; i++) emit(T_PARAM, NULL, NULL, vals[i], NULL, ir_type(args->children[i]->etype));
    char *count = str_printf("%d", argc);
    const char *rtype = ir_type(e->etype);
    char *res = NULL;
    if (want_result && strcmp(rtype, "void")) res = new_temp(rtype);
    emit(T_CALL, NULL, res, e->text, count, rtype);
    return res ? res : xstrdup("0");
}

static char *gen_expr(Node *e)
{
    switch (e->kind) {
    case N_INT:
    case N_FLOAT:
    case N_CHAR:
    case N_STRING:
    case N_BOOL:
        return literal_text(e);
    case N_IDENT:
        return xstrdup(e->sym ? e->sym->ir_name : e->text);
    case N_ADDR: {
        char *t = new_temp("pointer");
        emit(T_UNARY, "&", t, gen_expr(e->children[0]), NULL, "pointer");
        return t;
    }
    case N_UNOP: {
        char *v = gen_expr(e->children[0]);
        char *t = new_temp(e->etype);
        emit(T_UNARY, e->text, t, v, NULL, ir_type(e->etype));
        return t;
    }
    case N_BINOP: {
        char *a = gen_expr(e->children[0]);
        char *b = gen_expr(e->children[1]);
        char *t = new_temp(e->etype);
        emit(T_BINARY, e->text, t, a, b, ir_type(e->etype));
        return t;
    }
    case N_ASSIGN: {
        char *v = gen_expr(e->children[1]);
        char *x = gen_expr(e->children[0]);
        const char *type = ir_type(e->etype);
        if (!strcmp(e->text, "=")) {
            emit(T_ASSIGN, NULL, x, v, NULL, type);
        } else {
            char op[2] = { e->text[0], '\0' };
            emit(T_BINARY, op, x, x, v, type);
        }
        return x;
    }
    case N_PREFIX: {
        char *x = gen_expr(e->children[0]);
        emit(T_BINARY, e->text[0] == '+' ? "+" : "-", x, x, "1", ir_type(e->etype));
        return x;
    }
    case N_POSTFIX: {
        char *x = gen_expr(e->children[0]);
        char *t = new_temp(e->etype);
        emit(T_ASSIGN, NULL, t, x, NULL, ir_type(e->etype));
        emit(T_BINARY, e->text[0] == '+' ? "+" : "-", x, x, "1", ir_type(e->etype));
        return t;
    }
    case N_CALL:
        return gen_call(e, 1);
    default:
        return xstrdup("0");
    }
}

static void gen_print_value(Node *e)
{
    if (e->kind == N_BINOP && !strcmp(e->text, "+") && !strcmp(e->etype, "string")) {
        gen_print_value(e->children[0]);
        gen_print_value(e->children[1]);
        return;
    }
    char *v = gen_expr(e);
    emit(T_PRINT, NULL, NULL, v, NULL, ir_type(e->etype));
}

static void gen_stmt(Node *s);

static void gen_vardecl(Node *decl, int global)
{
    for (int i = 0; i < decl->count; i++) {
        Node *d = decl->children[i];
        const char *name = d->sym ? d->sym->ir_name : d->text;
        const char *type = ir_type(decl->dtype);
        if (global) {
            var_add(NULL, name, type, 0);
            char *init = NULL;
            if (d->count && is_constant(literal_text(d->children[0]))) init = literal_text(d->children[0]);
            else if (d->count && d->children[0]->kind == N_UNOP && !strcmp(d->children[0]->text, "-")
                     && is_constant(literal_text(d->children[0]->children[0])))
                init = str_printf("-%s", literal_text(d->children[0]->children[0]));
            else if (d->count && d->children[0]->kind == N_STRING) init = literal_text(d->children[0]);
            emit(T_GLOBAL, NULL, name, init, NULL, type);
        } else {
            var_add(current_func, name, type, 0);
            if (d->count) {
                char *v = gen_expr(d->children[0]);
                emit(T_ASSIGN, NULL, name, v, NULL, type);
            }
        }
    }
}

static void gen_expr_stmt(Node *e)
{
    if (e->kind == N_POSTFIX || e->kind == N_PREFIX) {
        char *x = gen_expr(e->children[0]);
        emit(T_BINARY, e->text[0] == '+' ? "+" : "-", x, x, "1", ir_type(e->etype));
    } else if (e->kind == N_CALL) {
        gen_call(e, 0);
    } else {
        gen_expr(e);
    }
}

static void push_loop(const char *brk, const char *cont)
{
    if (loop_top < MAX_LOOPS) {
        break_labels[loop_top] = brk;
        continue_labels[loop_top] = cont;
    }
    loop_top++;
}

static void gen_stmt(Node *s)
{
    if (!s) return;
    switch (s->kind) {
    case N_VARDECL:
        gen_vardecl(s, 0);
        break;
    case N_EXPR_STMT:
        gen_expr_stmt(s->children[0]);
        break;
    case N_BLOCK:
        for (int i = 0; i < s->count; i++) gen_stmt(s->children[i]);
        break;
    case N_IF: {
        char *c = gen_expr(s->children[0]);
        char *l_else = new_label();
        emit(T_IFFALSE, NULL, l_else, c, NULL, NULL);
        gen_stmt(s->children[1]);
        if (s->count > 2) {
            char *l_end = new_label();
            emit(T_GOTO, NULL, l_end, NULL, NULL, NULL);
            emit(T_LABEL, NULL, l_else, NULL, NULL, NULL);
            gen_stmt(s->children[2]);
            emit(T_LABEL, NULL, l_end, NULL, NULL, NULL);
        } else {
            emit(T_LABEL, NULL, l_else, NULL, NULL, NULL);
        }
        break;
    }
    case N_WHILE: {
        if (s->text && !strcmp(s->text, "do")) {
            char *l_body = new_label();
            char *l_cond = new_label();
            char *l_exit = new_label();
            emit(T_LABEL, NULL, l_body, NULL, NULL, NULL);
            push_loop(l_exit, l_cond);
            gen_stmt(s->children[1]);
            loop_top--;
            emit(T_LABEL, NULL, l_cond, NULL, NULL, NULL);
            char *c = gen_expr(s->children[0]);
            emit(T_IFFALSE, NULL, l_exit, c, NULL, NULL);
            emit(T_GOTO, NULL, l_body, NULL, NULL, NULL);
            emit(T_LABEL, NULL, l_exit, NULL, NULL, NULL);
            break;
        }
        char *l_start = new_label();
        char *l_end = new_label();
        emit(T_LABEL, NULL, l_start, NULL, NULL, NULL);
        char *c = gen_expr(s->children[0]);
        emit(T_IFFALSE, NULL, l_end, c, NULL, NULL);
        push_loop(l_end, l_start);
        gen_stmt(s->children[1]);
        loop_top--;
        emit(T_GOTO, NULL, l_start, NULL, NULL, NULL);
        emit(T_LABEL, NULL, l_end, NULL, NULL, NULL);
        break;
    }
    case N_FOR: {
        gen_stmt(s->children[0]);
        char *l_start = new_label();
        char *l_step = new_label();
        char *l_end = new_label();
        emit(T_LABEL, NULL, l_start, NULL, NULL, NULL);
        if (s->children[1]->kind != N_EMPTY) {
            char *c = gen_expr(s->children[1]);
            emit(T_IFFALSE, NULL, l_end, c, NULL, NULL);
        }
        push_loop(l_end, l_step);
        gen_stmt(s->children[3]);
        loop_top--;
        emit(T_LABEL, NULL, l_step, NULL, NULL, NULL);
        if (s->children[2]->kind != N_EMPTY) gen_expr_stmt(s->children[2]);
        emit(T_GOTO, NULL, l_start, NULL, NULL, NULL);
        emit(T_LABEL, NULL, l_end, NULL, NULL, NULL);
        break;
    }
    case N_RETURN:
        if (s->count) emit(T_RETURN, NULL, NULL, gen_expr(s->children[0]), NULL, ir_type(s->children[0]->etype));
        else emit(T_RETURN, NULL, NULL, NULL, NULL, "void");
        break;
    case N_BREAK:
        if (loop_top > 0 && loop_top <= MAX_LOOPS) emit(T_GOTO, NULL, break_labels[loop_top - 1], NULL, NULL, NULL);
        break;
    case N_CONTINUE:
        if (loop_top > 0 && loop_top <= MAX_LOOPS) emit(T_GOTO, NULL, continue_labels[loop_top - 1], NULL, NULL, NULL);
        break;
    case N_COUT:
        for (int i = 0; i < s->count; i++) {
            Node *item = s->children[i];
            if (item->kind == N_ENDL) emit(T_PRINT, NULL, NULL, "\"\\n\"", NULL, "string");
            else gen_print_value(item);
        }
        break;
    case N_CIN:
        for (int i = 0; i < s->count; i++) {
            Node *id = s->children[i];
            emit(T_READ, NULL, id->sym ? id->sym->ir_name : id->text, NULL, NULL, ir_type(id->etype));
        }
        break;
    case N_PRINT:
    case N_PRINTLN:
        if (s->count) gen_print_value(s->children[0]);
        if (s->kind == N_PRINTLN) emit(T_PRINT, NULL, NULL, "\"\\n\"", NULL, "string");
        break;
    default:
        break;
    }
}

static void gen_function(Node *f)
{
    current_func = f->text;
    Node *params = f->children[0];
    char *list = xstrdup("");
    for (int i = 0; i < params->count; i++) {
        Node *p = params->children[i];
        const char *name = p->sym ? p->sym->ir_name : p->text;
        var_add(current_func, name, ir_type(p->dtype), 1);
        char *next = str_printf("%s%s%s", list, i ? ", " : "", name);
        free(list);
        list = next;
    }
    emit(T_FUNC, NULL, f->text, list, NULL, ir_type(f->dtype));
    gen_stmt(f->children[1]);
    emit(T_ENDFUNC, NULL, f->text, NULL, NULL, NULL);
    current_func = NULL;
}

static void gen_top(Node *n)
{
    switch (n->kind) {
    case N_FUNC:
        gen_function(n);
        break;
    case N_VARDECL:
        gen_vardecl(n, 1);
        break;
    case N_CLASS: {
        Node *members = n->children[0];
        for (int i = 0; i < members->count; i++)
            if (members->children[i]->kind == N_VARDECL) gen_vardecl(members->children[i], 1);
        for (int i = 0; i < members->count; i++)
            if (members->children[i]->kind == N_FUNC) gen_function(members->children[i]);
        break;
    }
    default:
        break;
    }
}

void tac_generate(Node *root)
{
    temp_count = 0;
    label_count = 0;
    loop_top = 0;
    current_func = NULL;
    if (!root) return;
    for (int i = 0; i < root->count; i++)
        if (root->children[i]->kind == N_VARDECL) gen_top(root->children[i]);
    for (int i = 0; i < root->count; i++)
        if (root->children[i]->kind != N_VARDECL) gen_top(root->children[i]);
}

char *tac_to_string(const Tac *t)
{
    switch (t->kind) {
    case T_ASSIGN: return str_printf("%s = %s", t->res, t->a1);
    case T_BINARY: return str_printf("%s = %s %s %s", t->res, t->a1, t->op, t->a2);
    case T_UNARY: return str_printf("%s = %s%s", t->res, t->op, t->a1);
    case T_LABEL: return str_printf("%s:", t->res);
    case T_GOTO: return str_printf("goto %s", t->res);
    case T_IFFALSE: return str_printf("ifFalse %s goto %s", t->a1, t->res);
    case T_PARAM: return str_printf("param %s", t->a1);
    case T_CALL:
        if (t->res) return str_printf("%s = call %s, %s", t->res, t->a1, t->a2);
        return str_printf("call %s, %s", t->a1, t->a2);
    case T_RETURN:
        if (t->a1) return str_printf("return %s", t->a1);
        return xstrdup("return");
    case T_FUNC: return str_printf("func %s(%s)", t->res, t->a1 ? t->a1 : "");
    case T_ENDFUNC: return xstrdup("endfunc");
    case T_PRINT: return str_printf("print %s", t->a1);
    case T_READ: return str_printf("read %s", t->res);
    case T_GLOBAL:
        if (t->a1) return str_printf("global %s = %s", t->res, t->a1);
        return str_printf("global %s", t->res);
    }
    return xstrdup("");
}

void tac_quad(const Tac *t, const char **op, const char **a1, const char **a2, const char **res)
{
    *op = "";
    *a1 = t->a1 ? t->a1 : "";
    *a2 = t->a2 ? t->a2 : "";
    *res = t->res ? t->res : "";
    switch (t->kind) {
    case T_ASSIGN: *op = "="; break;
    case T_BINARY: *op = t->op; break;
    case T_UNARY: *op = !strcmp(t->op, "-") ? "uminus" : t->op; break;
    case T_LABEL: *op = "label"; break;
    case T_GOTO: *op = "goto"; break;
    case T_IFFALSE: *op = "ifFalse"; break;
    case T_PARAM: *op = "param"; break;
    case T_CALL: *op = "call"; break;
    case T_RETURN: *op = "return"; break;
    case T_FUNC: *op = "func"; *a1 = t->res; *a2 = ""; *res = ""; break;
    case T_ENDFUNC: *op = "endfunc"; *a1 = ""; *res = ""; break;
    case T_PRINT: *op = "print"; break;
    case T_READ: *op = "read"; break;
    case T_GLOBAL: *op = "global"; break;
    }
}
