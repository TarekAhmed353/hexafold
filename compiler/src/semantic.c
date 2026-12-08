#include "semantic.h"

ErrorList g_semantic_errors;

static Symbol *current_func;
static int loop_depth;
static StrList used_names;
static StrList global_names;

#define ERR(line, ...) errors_add(&g_semantic_errors, line, __VA_ARGS__)

const char *type_norm(const char *type)
{
    if (!type) return "void";
    if (strcmp(type, "boolean") == 0) return "bool";
    if (strcmp(type, "String") == 0) return "string";
    if (strchr(type, '[')) return "array";
    return type;
}

int type_is_floating(const char *type)
{
    type = type_norm(type);
    return strcmp(type, "double") == 0 || strcmp(type, "float") == 0;
}

static const char *show(const char *type)
{
    type = type_norm(type);
    if (g_lang == LANG_JAVA) {
        if (strcmp(type, "bool") == 0) return "boolean";
        if (strcmp(type, "string") == 0) return "String";
    }
    return type;
}

static int is_numeric(const char *t)
{
    t = type_norm(t);
    if (!strcmp(t, "int") || !strcmp(t, "float") || !strcmp(t, "double") || !strcmp(t, "char")) return 1;
    if (!strcmp(t, "bool") && g_lang != LANG_JAVA) return 1;
    return 0;
}

static int rank(const char *t)
{
    t = type_norm(t);
    if (!strcmp(t, "double")) return 4;
    if (!strcmp(t, "float")) return 3;
    if (!strcmp(t, "int")) return 2;
    if (!strcmp(t, "char")) return 1;
    return 0;
}

static const char *wider(const char *a, const char *b)
{
    int ra = rank(a), rb = rank(b);
    int r = ra > rb ? ra : rb;
    if (r == 4) return "double";
    if (r == 3) return "float";
    return "int";
}

static int assignable(const char *target, const char *source)
{
    target = type_norm(target);
    source = type_norm(source);
    if (!strcmp(source, "error") || !strcmp(target, "error")) return 1;
    if (!strcmp(target, source)) return 1;
    if (!strcmp(source, "void") || !strcmp(target, "void")) return 0;
    if (!strcmp(target, "string") || !strcmp(source, "string")) return 0;
    if (!strcmp(target, "array") || !strcmp(source, "array")) return 0;
    if (!is_numeric(target) || !is_numeric(source)) return 0;
    if (g_lang == LANG_JAVA && rank(source) > rank(target)) return 0;
    return 1;
}

static int valid_type_for_lang(const char *type, int line)
{
    if (g_lang == LANG_JAVA && strcmp(type, "bool") == 0) {
        ERR(line, "Unknown type 'bool' in Java, use 'boolean'");
        return 0;
    }
    if (g_lang != LANG_JAVA && strcmp(type, "boolean") == 0) {
        ERR(line, "Unknown type 'boolean' in %s, use 'bool'", g_lang == LANG_C ? "C" : "C++");
        return 0;
    }
    if (g_lang != LANG_JAVA && strncmp(type, "String", 6) == 0) {
        ERR(line, "'String' is not a type in %s", g_lang == LANG_C ? "C" : "C++");
        return 0;
    }
    return 1;
}

static int is_reserved_ir(const char *name)
{
    if ((name[0] == 't' || name[0] == 'L') && name[1]) {
        for (const char *p = name + 1; *p; p++)
            if (*p < '0' || *p > '9') return 0;
        return 1;
    }
    return 0;
}

static void assign_ir_name(Symbol *sym)
{
    char *base = is_reserved_ir(sym->name) ? str_printf("_%s", sym->name) : xstrdup(sym->name);
    char *name = xstrdup(base);
    int n = 1;
    while (strlist_index(&used_names, name) >= 0 || (!sym->is_global && strlist_index(&global_names, name) >= 0)) {
        free(name);
        name = str_printf("%s_%d", base, n++);
    }
    free(sym->ir_name);
    sym->ir_name = name;
    if (sym->is_global) strlist_add(&global_names, name);
    else strlist_add(&used_names, name);
    free(base);
}

static Symbol *declare_variable(const char *name, const char *type, const char *kind, int line)
{
    Symbol *old = symtab_lookup_current(name);
    if (old) {
        ERR(line, "Redeclaration of '%s' (first declared on line %d)", name, old->line);
        return old;
    }
    if (strcmp(type_norm(type), "void") == 0) {
        ERR(line, "Variable '%s' cannot have type void", name);
    }
    Symbol *sym = symtab_declare(name, type, kind, line);
    sym->func = current_func ? xstrdup(current_func->name) : NULL;
    sym->is_global = current_func == NULL;
    assign_ir_name(sym);
    return sym;
}

static const char *check_expr(Node *e);

static const char *set_type(Node *e, const char *type)
{
    e->etype = xstrdup(type);
    return e->etype;
}

static Symbol *resolve_variable(Node *id)
{
    Symbol *sym = symtab_lookup(id->text);
    if (!sym) {
        ERR(id->line, "Undeclared variable '%s'", id->text);
        return NULL;
    }
    if (!strcmp(sym->kind, "function") || !strcmp(sym->kind, "class")) {
        ERR(id->line, "'%s' is a %s, not a variable", id->text, sym->kind);
        return NULL;
    }
    id->sym = sym;
    set_type(id, type_norm(sym->type));
    return sym;
}

static const char *check_call(Node *e)
{
    Node *args = e->count ? e->children[0] : NULL;
    int argc = args ? args->count : 0;
    for (int i = 0; i < argc; i++) check_expr(args->children[i]);

    Symbol *sym = symtab_lookup(e->text);
    if (!sym && (!strcmp(e->text, "printf") || !strcmp(e->text, "scanf"))) {
        if (g_lang == LANG_JAVA) {
            ERR(e->line, "'%s' is not available in Java, use System.out.println", e->text);
            return set_type(e, "error");
        }
        if (argc == 0 || args->children[0]->kind != N_STRING) {
            ERR(e->line, "First argument of '%s' must be a format string", e->text);
        }
        if (!strcmp(e->text, "scanf")) {
            for (int i = 1; i < argc; i++)
                if (args->children[i]->kind != N_ADDR)
                    ERR(e->line, "Argument %d of 'scanf' must be an address like &x", i + 1);
        }
        return set_type(e, "int");
    }
    if (!sym) {
        ERR(e->line, "Undeclared function '%s'", e->text);
        return set_type(e, "error");
    }
    if (strcmp(sym->kind, "function") != 0) {
        ERR(e->line, "'%s' is not a function", e->text);
        return set_type(e, "error");
    }
    e->sym = sym;
    if (argc != sym->param_count) {
        ERR(e->line, "Function '%s' expects %d argument%s but got %d",
            e->text, sym->param_count, sym->param_count == 1 ? "" : "s", argc);
    } else {
        for (int i = 0; i < argc; i++) {
            const char *at = args->children[i]->etype;
            if (!assignable(sym->param_types[i], at))
                ERR(e->line, "Argument %d of '%s': cannot convert %s to %s",
                    i + 1, e->text, show(at), show(sym->param_types[i]));
        }
    }
    return set_type(e, type_norm(sym->type));
}

static const char *check_expr(Node *e)
{
    if (!e) return "error";
    switch (e->kind) {
    case N_INT: return set_type(e, "int");
    case N_FLOAT: return set_type(e, "double");
    case N_CHAR: return set_type(e, "char");
    case N_STRING: return set_type(e, "string");
    case N_BOOL: return set_type(e, "bool");
    case N_IDENT: {
        Symbol *sym = resolve_variable(e);
        return sym ? e->etype : set_type(e, "error");
    }
    case N_ADDR: {
        Symbol *sym = resolve_variable(e->children[0]);
        if (g_lang == LANG_JAVA) ERR(e->line, "The '&' operator is not available in Java");
        (void)sym;
        return set_type(e, "pointer");
    }
    case N_PREFIX:
    case N_POSTFIX: {
        Symbol *sym = resolve_variable(e->children[0]);
        if (sym && !is_numeric(sym->type))
            ERR(e->line, "Operator '%s' needs a numeric variable, '%s' is %s", e->text, sym->name, show(sym->type));
        return set_type(e, sym ? type_norm(sym->type) : "error");
    }
    case N_ASSIGN: {
        Node *id = e->children[0];
        const char *rt = check_expr(e->children[1]);
        Symbol *sym = resolve_variable(id);
        if (!sym) return set_type(e, "error");
        const char *lt = type_norm(sym->type);
        if (!strcmp(e->text, "=")) {
            if (!assignable(lt, rt))
                ERR(e->line, "Type mismatch: cannot assign %s to %s variable '%s'", show(rt), show(lt), sym->name);
        } else {
            int string_append = !strcmp(e->text, "+=") && !strcmp(lt, "string") && g_lang == LANG_JAVA;
            if (!string_append && (!is_numeric(lt) || !is_numeric(rt)) && strcmp(rt, "error"))
                ERR(e->line, "Type mismatch: invalid operands for '%s' (%s and %s)", e->text, show(lt), show(rt));
        }
        return set_type(e, lt);
    }
    case N_UNOP: {
        const char *t = check_expr(e->children[0]);
        if (!strcmp(e->text, "!")) {
            if (g_lang == LANG_JAVA && strcmp(t, "bool") && strcmp(t, "error"))
                ERR(e->line, "Operator '!' needs a boolean, got %s", show(t));
            return set_type(e, "bool");
        }
        if (!is_numeric(t) && strcmp(t, "error"))
            ERR(e->line, "Operator '-' needs a number, got %s", show(t));
        return set_type(e, strcmp(t, "char") == 0 || strcmp(t, "bool") == 0 ? "int" : t);
    }
    case N_BINOP: {
        const char *a = check_expr(e->children[0]);
        const char *b = check_expr(e->children[1]);
        const char *op = e->text;
        if (!strcmp(a, "error") || !strcmp(b, "error")) return set_type(e, "error");
        if (!strcmp(op, "&&") || !strcmp(op, "||")) {
            if (g_lang == LANG_JAVA && (strcmp(a, "bool") || strcmp(b, "bool")))
                ERR(e->line, "Operator '%s' needs boolean operands, got %s and %s", op, show(a), show(b));
            return set_type(e, "bool");
        }
        if (!strcmp(op, "==") || !strcmp(op, "!=")) {
            if (!(is_numeric(a) && is_numeric(b)) && strcmp(a, b))
                ERR(e->line, "Cannot compare %s with %s", show(a), show(b));
            return set_type(e, "bool");
        }
        if (!strcmp(op, "<") || !strcmp(op, ">") || !strcmp(op, "<=") || !strcmp(op, ">=")) {
            if (!is_numeric(a) || !is_numeric(b))
                ERR(e->line, "Operator '%s' needs numbers, got %s and %s", op, show(a), show(b));
            return set_type(e, "bool");
        }
        if (!strcmp(op, "+") && (!strcmp(a, "string") || !strcmp(b, "string"))) {
            if (g_lang != LANG_JAVA)
                ERR(e->line, "Cannot use '+' on string literals in %s", g_lang == LANG_C ? "C" : "C++");
            return set_type(e, "string");
        }
        if (!is_numeric(a) || !is_numeric(b)) {
            ERR(e->line, "Operator '%s' needs numbers, got %s and %s", op, show(a), show(b));
            return set_type(e, "error");
        }
        if (!strcmp(op, "%") && g_lang != LANG_JAVA && (type_is_floating(a) || type_is_floating(b)))
            ERR(e->line, "Operator '%%' needs integer operands, got %s and %s", show(a), show(b));
        return set_type(e, wider(a, b));
    }
    case N_CALL:
        return check_call(e);
    default:
        return set_type(e, "error");
    }
}

static void check_condition(Node *cond, const char *what)
{
    const char *t = check_expr(cond);
    if (g_lang == LANG_JAVA && strcmp(t, "bool") && strcmp(t, "error"))
        ERR(cond->line, "Condition of '%s' must be boolean, got %s", what, show(t));
}

static void check_stmt(Node *s);

static void check_vardecl(Node *decl)
{
    valid_type_for_lang(decl->dtype, decl->line);
    for (int i = 0; i < decl->count; i++) {
        Node *d = decl->children[i];
        if (d->count) {
            const char *t = check_expr(d->children[0]);
            if (!assignable(decl->dtype, t))
                ERR(d->line, "Type mismatch: cannot assign %s to %s variable '%s'", show(t), show(decl->dtype), d->text);
        }
        d->sym = declare_variable(d->text, decl->dtype, "variable", d->line);
    }
}

static void check_block_in_scope(Node *block)
{
    for (int i = 0; i < block->count; i++) check_stmt(block->children[i]);
}

static void check_stmt(Node *s)
{
    if (!s) return;
    switch (s->kind) {
    case N_VARDECL:
        check_vardecl(s);
        break;
    case N_EXPR_STMT:
        check_expr(s->children[0]);
        break;
    case N_BLOCK:
        symtab_push(NULL);
        check_block_in_scope(s);
        symtab_pop();
        break;
    case N_IF:
        check_condition(s->children[0], "if");
        check_stmt(s->children[1]);
        if (s->count > 2) check_stmt(s->children[2]);
        break;
    case N_WHILE:
        check_condition(s->children[0], "while");
        loop_depth++;
        check_stmt(s->children[1]);
        loop_depth--;
        break;
    case N_FOR:
        symtab_push(NULL);
        check_stmt(s->children[0]);
        if (s->children[1]->kind != N_EMPTY) check_condition(s->children[1], "for");
        if (s->children[2]->kind != N_EMPTY) check_expr(s->children[2]);
        loop_depth++;
        check_stmt(s->children[3]);
        loop_depth--;
        symtab_pop();
        break;
    case N_RETURN: {
        const char *rt = current_func ? type_norm(current_func->type) : "void";
        if (s->count) {
            const char *t = check_expr(s->children[0]);
            if (!strcmp(rt, "void"))
                ERR(s->line, "Function '%s' is void and cannot return a value", current_func ? current_func->name : "?");
            else if (!assignable(rt, t))
                ERR(s->line, "Type mismatch: function '%s' returns %s but got %s", current_func->name, show(rt), show(t));
        } else if (strcmp(rt, "void")) {
            ERR(s->line, "Function '%s' must return a %s value", current_func ? current_func->name : "?", show(rt));
        }
        break;
    }
    case N_BREAK:
        if (loop_depth == 0) ERR(s->line, "'break' used outside of a loop");
        break;
    case N_CONTINUE:
        if (loop_depth == 0) ERR(s->line, "'continue' used outside of a loop");
        break;
    case N_COUT:
        if (g_lang != LANG_CPP) ERR(s->line, "'cout' is only available in C++");
        for (int i = 0; i < s->count; i++)
            if (s->children[i]->kind != N_ENDL) check_expr(s->children[i]);
        break;
    case N_CIN:
        if (g_lang != LANG_CPP) ERR(s->line, "'cin' is only available in C++");
        for (int i = 0; i < s->count; i++) resolve_variable(s->children[i]);
        break;
    case N_PRINT:
    case N_PRINTLN:
        if (g_lang != LANG_JAVA) ERR(s->line, "'System.out.%s' is only available in Java", s->kind == N_PRINT ? "print" : "println");
        if (s->count) check_expr(s->children[0]);
        break;
    default:
        break;
    }
}

static int always_returns(Node *s)
{
    if (!s) return 0;
    switch (s->kind) {
    case N_RETURN: return 1;
    case N_BLOCK:
        for (int i = 0; i < s->count; i++)
            if (always_returns(s->children[i])) return 1;
        return 0;
    case N_IF:
        return s->count > 2 && always_returns(s->children[1]) && always_returns(s->children[2]);
    default:
        return 0;
    }
}

static void declare_function(Node *f)
{
    Symbol *old = symtab_lookup_current(f->text);
    if (old) {
        ERR(f->line, "Redeclaration of '%s' (first declared on line %d)", f->text, old->line);
        return;
    }
    valid_type_for_lang(f->dtype, f->line);
    Symbol *sym = symtab_declare(f->text, f->dtype, "function", f->line);
    Node *params = f->children[0];
    sym->param_count = params->count;
    sym->param_types = xmalloc(sizeof(char *) * (size_t)(params->count + 1));
    for (int i = 0; i < params->count; i++) sym->param_types[i] = xstrdup(params->children[i]->dtype);
    f->sym = sym;
}

static void check_function(Node *f)
{
    if (!f->sym) return;
    current_func = f->sym;
    loop_depth = 0;
    used_names.count = 0;
    symtab_push(f->text);
    Node *params = f->children[0];
    for (int i = 0; i < params->count; i++) {
        Node *p = params->children[i];
        valid_type_for_lang(p->dtype, p->line);
        p->sym = declare_variable(p->text, p->dtype, "parameter", p->line);
    }
    Node *body = f->children[1];
    check_block_in_scope(body);
    if (strcmp(type_norm(f->dtype), "void") && strcmp(f->text, "main") && !always_returns(body))
        ERR(f->line, "Missing return statement in non-void function '%s'", f->text);
    symtab_pop();
    current_func = NULL;
}

static void check_global_decl(Node *decl)
{
    check_vardecl(decl);
}

static void check_class(Node *c)
{
    if (g_lang != LANG_JAVA) ERR(c->line, "'class %s' uses Java syntax, classes are only supported in Java here", c->text);
    if (symtab_lookup_current(c->text))
        ERR(c->line, "Redeclaration of '%s'", c->text);
    else
        symtab_declare(c->text, "class", "class", c->line);
    Node *members = c->children[0];
    symtab_push(c->text);
    for (int i = 0; i < members->count; i++)
        if (members->children[i]->kind == N_FUNC) declare_function(members->children[i]);
    for (int i = 0; i < members->count; i++) {
        Node *m = members->children[i];
        if (m->kind == N_FUNC) check_function(m);
        else if (m->kind == N_VARDECL) check_global_decl(m);
    }
    symtab_pop();
}

void semantic_check(Node *root)
{
    symtab_init();
    current_func = NULL;
    if (!root) return;

    for (int i = 0; i < root->count; i++)
        if (root->children[i]->kind == N_FUNC) declare_function(root->children[i]);

    for (int i = 0; i < root->count; i++) {
        Node *n = root->children[i];
        switch (n->kind) {
        case N_FUNC:
            if (g_lang == LANG_JAVA) ERR(n->line, "Method '%s' must be inside a class in Java", n->text);
            check_function(n);
            break;
        case N_VARDECL:
            if (g_lang == LANG_JAVA) ERR(n->line, "Variables must be declared inside a class in Java");
            check_global_decl(n);
            break;
        case N_CLASS:
            check_class(n);
            break;
        default:
            break;
        }
    }

    int has_main = 0;
    for (int i = 0; i < g_symbols.count; i++)
        if (!strcmp(g_symbols.items[i]->kind, "function") && !strcmp(g_symbols.items[i]->name, "main")) has_main = 1;
    if (!has_main) ERR(1, "No 'main' function found");
}
