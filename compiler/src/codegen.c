#include "codegen.h"
#include "semantic.h"

StrList g_asm;

static StrList text;
static StrList rodata;
static StrList data;
static StrList string_values;
static StrList float_values;

static const char *func_name;
static const char *func_type;
static StrList locals;
static int needs_return_label;

static StrList pending_params;

static const TacList *func_list;
static int func_start;
static int func_end;

static int used_fmt_ld, used_fmt_c, used_fmt_s, used_fmt_g, used_in_ld, used_in_lf, used_in_c, used_bool;
static int used_printf, used_scanf, used_putchar;

static const char *int_regs[] = { "rdi", "rsi", "rdx", "rcx", "r8", "r9" };

static void emitf(StrList *list, const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    char *s = str_vprintf(fmt, ap);
    va_end(ap);
    strlist_add(list, s);
    free(s);
}

#define INS(...) emitf(&text, "    " __VA_ARGS__)

static int is_string_literal(const char *s)
{
    return s && s[0] == '"';
}

static char *db_from_literal(const char *lit)
{
    char *out = xstrdup("");
    char run[1024];
    int run_len = 0;
    size_t n = strlen(lit);
    const char *p = lit + 1;
    const char *end = lit + (n > 0 ? n - 1 : 0);

#define APPEND(str) do { char *t__ = str_printf("%s%s%s", out, *out ? ", " : "", str); free(out); out = t__; } while (0)
#define FLUSH() do { if (run_len) { run[run_len] = '\0'; char *q__ = str_printf("\"%s\"", run); APPEND(q__); free(q__); run_len = 0; } } while (0)

    while (p < end) {
        int c = (unsigned char)*p++;
        if (c == '\\' && p < end) {
            int e = (unsigned char)*p++;
            switch (e) {
            case 'n': c = 10; break;
            case 't': c = 9; break;
            case 'r': c = 13; break;
            case '0': c = 0; break;
            case '\\': c = 92; break;
            case '"': c = 34; break;
            case '\'': c = 39; break;
            default: c = e; break;
            }
        }
        if (c >= 32 && c < 127 && c != '"' && run_len < (int)sizeof run - 2) {
            run[run_len++] = (char)c;
        } else {
            FLUSH();
            char num[8];
            snprintf(num, sizeof num, "%d", c);
            APPEND(num);
        }
    }
    FLUSH();
    APPEND("0");
#undef APPEND
#undef FLUSH
    return out;
}

static const char *string_label(const char *lit)
{
    int i = strlist_index(&string_values, lit);
    if (i < 0) {
        strlist_add(&string_values, lit);
        i = string_values.count - 1;
        char *db = db_from_literal(lit);
        emitf(&rodata, "    str%d db %s", i, db);
        free(db);
    }
    static char buf[32];
    snprintf(buf, sizeof buf, "str%d", i);
    return buf;
}

static char *nasm_float(double d)
{
    char *s = str_printf("%.17g", d);
    if (!strchr(s, '.')) {
        char *e = strchr(s, 'e');
        char *t;
        if (e) t = str_printf("%.*s.0%s", (int)(e - s), s, e);
        else t = str_printf("%s.0", s);
        free(s);
        s = t;
    }
    return s;
}

static const char *float_label(double d)
{
    char *key = nasm_float(d);
    int i = strlist_index(&float_values, key);
    if (i < 0) {
        strlist_add(&float_values, key);
        i = float_values.count - 1;
        emitf(&rodata, "    flt%d dq %s", i, key);
    }
    free(key);
    static char buf[32];
    snprintf(buf, sizeof buf, "flt%d", i);
    return buf;
}

static int local_offset(const char *name)
{
    int i = strlist_index(&locals, name);
    return i < 0 ? 0 : (i + 1) * 8;
}

static char *mem(const char *name)
{
    int off = local_offset(name);
    if (off) return str_printf("qword [rbp-%d]", off);
    return str_printf("qword [rel %s]", name);
}

static int is_double(const char *x)
{
    if (!x || is_string_literal(x)) return 0;
    int f;
    long i;
    double d;
    if (const_value(x, &f, &i, &d)) return f;
    return type_is_floating(var_type(func_name, x));
}

static int dest_is_double(const char *name)
{
    return type_is_floating(var_type(func_name, name));
}

static void load_int(const char *reg, const char *x)
{
    int f;
    long i;
    double d;
    if (is_string_literal(x)) {
        INS("lea %s, [rel %s]", reg, string_label(x));
    } else if (const_value(x, &f, &i, &d)) {
        INS("mov %s, %ld", reg, f ? (long)d : i);
    } else {
        char *m = mem(x);
        if (is_double(x)) INS("cvttsd2si %s, %s", reg, m);
        else INS("mov %s, %s", reg, m);
        free(m);
    }
}

static void load_dbl(const char *xreg, const char *x)
{
    int f;
    long i;
    double d;
    if (const_value(x, &f, &i, &d)) {
        INS("movsd %s, [rel %s]", xreg, float_label(f ? d : (double)i));
    } else {
        char *m = mem(x);
        if (is_double(x)) INS("movsd %s, %s", xreg, m);
        else INS("cvtsi2sd %s, %s", xreg, m);
        free(m);
    }
}

static void store_rax(const char *dest)
{
    char *m = mem(dest);
    if (dest_is_double(dest)) {
        INS("cvtsi2sd xmm0, rax");
        INS("movsd %s, xmm0", m);
    } else {
        INS("mov %s, rax", m);
    }
    free(m);
}

static void store_xmm0(const char *dest)
{
    char *m = mem(dest);
    if (dest_is_double(dest)) {
        INS("movsd %s, xmm0", m);
    } else {
        INS("cvttsd2si rax, xmm0");
        INS("mov %s, rax", m);
    }
    free(m);
}

static void gen_assign(const Tac *t)
{
    if (dest_is_double(t->res)) {
        load_dbl("xmm0", t->a1);
        store_xmm0(t->res);
    } else {
        load_int("rax", t->a1);
        store_rax(t->res);
    }
}

static const char *int_set(const char *op)
{
    if (!strcmp(op, "<")) return "setl";
    if (!strcmp(op, "<=")) return "setle";
    if (!strcmp(op, ">")) return "setg";
    if (!strcmp(op, ">=")) return "setge";
    if (!strcmp(op, "==")) return "sete";
    return "setne";
}

static const char *dbl_set(const char *op)
{
    if (!strcmp(op, "<")) return "setb";
    if (!strcmp(op, "<=")) return "setbe";
    if (!strcmp(op, ">")) return "seta";
    if (!strcmp(op, ">=")) return "setae";
    if (!strcmp(op, "==")) return "sete";
    return "setne";
}

static int is_relational(const char *op)
{
    return !strcmp(op, "<") || !strcmp(op, "<=") || !strcmp(op, ">") || !strcmp(op, ">=")
        || !strcmp(op, "==") || !strcmp(op, "!=");
}

static void gen_binary(const Tac *t)
{
    const char *op = t->op;
    int floating = is_double(t->a1) || is_double(t->a2);

    if (t->type && !strcmp(t->type, "string")) {
        INS("; string concatenation '%s = %s + %s' is handled by the runtime", t->res, t->a1, t->a2);
        return;
    }
    if (!strcmp(op, "&&") || !strcmp(op, "||")) {
        load_int("rax", t->a1);
        load_int("rcx", t->a2);
        INS("cmp rax, 0");
        INS("setne al");
        INS("cmp rcx, 0");
        INS("setne cl");
        INS("%s al, cl", !strcmp(op, "&&") ? "and" : "or");
        INS("movzx rax, al");
        store_rax(t->res);
        return;
    }
    if (is_relational(op)) {
        if (floating) {
            load_dbl("xmm0", t->a1);
            load_dbl("xmm1", t->a2);
            INS("ucomisd xmm0, xmm1");
            INS("%s al", dbl_set(op));
        } else {
            load_int("rax", t->a1);
            load_int("rcx", t->a2);
            INS("cmp rax, rcx");
            INS("%s al", int_set(op));
        }
        INS("movzx rax, al");
        store_rax(t->res);
        return;
    }
    if (floating && strcmp(op, "%")) {
        load_dbl("xmm0", t->a1);
        load_dbl("xmm1", t->a2);
        const char *ins = !strcmp(op, "+") ? "addsd" : !strcmp(op, "-") ? "subsd" : !strcmp(op, "*") ? "mulsd" : "divsd";
        INS("%s xmm0, xmm1", ins);
        store_xmm0(t->res);
        return;
    }
    if (!strcmp(op, "**")) {
        static int pow_count;
        int id = pow_count++;
        load_int("r8", t->a1);
        load_int("rcx", t->a2);
        INS("mov rax, 1");
        emitf(&text, ".pow%d:", id);
        INS("cmp rcx, 0");
        INS("jle .pow%d_end", id);
        INS("imul rax, r8");
        INS("dec rcx");
        INS("jmp .pow%d", id);
        emitf(&text, ".pow%d_end:", id);
        store_rax(t->res);
        return;
    }
    load_int("rax", t->a1);
    load_int("rcx", t->a2);
    if (!strcmp(op, "+")) INS("add rax, rcx");
    else if (!strcmp(op, "-")) INS("sub rax, rcx");
    else if (!strcmp(op, "*")) INS("imul rax, rcx");
    else {
        INS("cqo");
        INS("idiv rcx");
        if (!strcmp(op, "%")) INS("mov rax, rdx");
    }
    store_rax(t->res);
}

static void gen_unary(const Tac *t)
{
    if (!strcmp(t->op, "&")) {
        int off = local_offset(t->a1);
        if (off) INS("lea rax, [rbp-%d]", off);
        else INS("lea rax, [rel %s]", t->a1);
        store_rax(t->res);
    } else if (!strcmp(t->op, "!")) {
        load_int("rax", t->a1);
        INS("cmp rax, 0");
        INS("sete al");
        INS("movzx rax, al");
        store_rax(t->res);
    } else if (is_double(t->a1)) {
        load_dbl("xmm1", t->a1);
        INS("pxor xmm0, xmm0");
        INS("subsd xmm0, xmm1");
        store_xmm0(t->res);
    } else {
        load_int("rax", t->a1);
        INS("neg rax");
        store_rax(t->res);
    }
}

static const char *address_target(const char *temp)
{
    for (int i = func_start; i < func_end; i++) {
        const Tac *u = &func_list->items[i];
        if (u->kind == T_UNARY && !strcmp(u->op, "&") && u->res && !strcmp(u->res, temp)) return u->a1;
    }
    return NULL;
}

static void widen_scanf_ints(void)
{
    if (pending_params.count == 0 || !is_string_literal(pending_params.items[0])) return;
    const char *f = pending_params.items[0];
    int arg = 1;
    for (const char *p = f + 1; *p; p++) {
        if (*p != '%') continue;
        p++;
        if (*p == '%') continue;
        int suppress = 0;
        if (*p == '*') {
            suppress = 1;
            p++;
        }
        while (*p >= '0' && *p <= '9') p++;
        int has_length = 0;
        while (*p && strchr("hlLjzt", *p)) {
            has_length = 1;
            p++;
        }
        if (!*p) break;
        char conv = *p;
        if (suppress) continue;
        if (arg >= pending_params.count) break;
        const char *ptr = pending_params.items[arg++];
        if (has_length || (conv != 'd' && conv != 'i')) continue;
        const char *var = address_target(ptr);
        if (!var || strcmp(type_norm(var_type(func_name, var)), "int")) continue;
        int off = local_offset(var);
        if (off) {
            INS("movsxd rax, dword [rbp-%d]", off);
            INS("mov qword [rbp-%d], rax", off);
        } else {
            INS("movsxd rax, dword [rel %s]", var);
            INS("mov qword [rel %s], rax", var);
        }
    }
}

static void gen_call(const Tac *t)
{
    int ni = 0, nx = 0;
    int is_libc = !strcmp(t->a1, "printf") || !strcmp(t->a1, "scanf");
    for (int i = 0; i < pending_params.count; i++) {
        const char *p = pending_params.items[i];
        if (is_double(p) && nx < 8) {
            char reg[8];
            snprintf(reg, sizeof reg, "xmm%d", nx++);
            load_dbl(reg, p);
        } else if (ni < 6) {
            load_int(int_regs[ni++], p);
        } else {
            INS("; argument %d does not fit in a register and is skipped", i + 1);
        }
    }
    if (is_libc) {
        if (!strcmp(t->a1, "printf")) used_printf = 1;
        else used_scanf = 1;
        if (nx) INS("mov eax, %d", nx);
        else INS("xor eax, eax");
    }
    if (is_libc) INS("call %s wrt ..plt", t->a1);
    else INS("call %s", t->a1);
    if (t->res) {
        if (type_is_floating(t->type)) store_xmm0(t->res);
        else store_rax(t->res);
    }
    if (!strcmp(t->a1, "scanf")) widen_scanf_ints();
    pending_params.count = 0;
}

static void call_printf(void)
{
    used_printf = 1;
    INS("call printf wrt ..plt");
}

static void gen_print(const Tac *t)
{
    const char *type = t->type ? t->type : "int";
    if (is_string_literal(t->a1) && !strcmp(t->a1, "\"\\n\"")) {
        used_putchar = 1;
        INS("mov edi, 10");
        INS("call putchar wrt ..plt");
        return;
    }
    if (!strcmp(type, "string")) {
        used_fmt_s = 1;
        INS("lea rdi, [rel fmt_s]");
        load_int("rsi", t->a1);
        INS("xor eax, eax");
        call_printf();
    } else if (type_is_floating(type)) {
        used_fmt_g = 1;
        INS("lea rdi, [rel fmt_g]");
        load_dbl("xmm0", t->a1);
        INS("mov eax, 1");
        call_printf();
    } else if (!strcmp(type, "char")) {
        used_fmt_c = 1;
        INS("lea rdi, [rel fmt_c]");
        load_int("rsi", t->a1);
        INS("xor eax, eax");
        call_printf();
    } else if (!strcmp(type, "bool") && g_lang == LANG_JAVA) {
        used_fmt_s = 1;
        used_bool = 1;
        load_int("rax", t->a1);
        INS("lea rsi, [rel str_true]");
        INS("lea rdx, [rel str_false]");
        INS("test rax, rax");
        INS("cmovz rsi, rdx");
        INS("lea rdi, [rel fmt_s]");
        INS("xor eax, eax");
        call_printf();
    } else {
        used_fmt_ld = 1;
        INS("lea rdi, [rel fmt_ld]");
        load_int("rsi", t->a1);
        INS("xor eax, eax");
        call_printf();
    }
}

static void gen_read(const Tac *t)
{
    const char *type = t->type ? t->type : "int";
    const char *fmt;
    if (type_is_floating(type)) {
        used_in_lf = 1;
        fmt = "in_lf";
    } else if (!strcmp(type, "char")) {
        used_in_c = 1;
        fmt = "in_c";
        char *m = mem(t->res);
        INS("mov %s, 0", m);
        free(m);
    } else {
        used_in_ld = 1;
        fmt = "in_ld";
    }
    used_scanf = 1;
    INS("lea rdi, [rel %s]", fmt);
    int off = local_offset(t->res);
    if (off) INS("lea rsi, [rbp-%d]", off);
    else INS("lea rsi, [rel %s]", t->res);
    INS("xor eax, eax");
    INS("call scanf wrt ..plt");
}

static void add_local(const char *name)
{
    if (!name || is_string_literal(name) || is_constant(name)) return;
    if (strlist_index(&locals, name) >= 0) return;
    for (int i = 0; i < g_vars.count; i++) {
        VarInfo *v = &g_vars.items[i];
        if (v->func && !strcmp(v->func, func_name) && !strcmp(v->name, name)) {
            strlist_add(&locals, name);
            return;
        }
    }
}

static int gen_function(const TacList *list, int start)
{
    const Tac *f = &list->items[start];
    func_name = f->res;
    func_type = f->type ? f->type : "void";
    locals.count = 0;
    pending_params.count = 0;
    needs_return_label = 0;

    StrList params = {0};
    if (f->a1 && *f->a1) {
        char *copy = xstrdup(f->a1);
        for (char *tok = strtok(copy, ", "); tok; tok = strtok(NULL, ", ")) {
            strlist_add(&params, tok);
            strlist_add(&locals, tok);
        }
        free(copy);
    }
    int end = start + 1;
    while (end < list->count && list->items[end].kind != T_ENDFUNC) end++;
    func_list = list;
    func_start = start;
    func_end = end;
    for (int i = start + 1; i < end; i++) {
        const Tac *t = &list->items[i];
        if (t->kind == T_LABEL || t->kind == T_GOTO) continue;
        if (t->kind == T_CALL) {
            add_local(t->res);
            continue;
        }
        add_local(t->res);
        add_local(t->a1);
        add_local(t->a2);
    }
    for (int i = 0; i < g_vars.count; i++) {
        VarInfo *v = &g_vars.items[i];
        if (v->func && !strcmp(v->func, func_name) && !is_temp(v->name)) add_local(v->name);
    }

    int frame = locals.count * 8;
    if (frame % 16) frame += 8;

    emitf(&text, "");
    emitf(&text, "%s:", func_name);
    INS("push rbp");
    INS("mov rbp, rsp");
    if (frame) INS("sub rsp, %d", frame);

    int ni = 0, nx = 0;
    for (int i = 0; i < params.count; i++) {
        int off = local_offset(params.items[i]);
        if (type_is_floating(var_type(func_name, params.items[i])) && nx < 8) {
            INS("movsd qword [rbp-%d], xmm%d", off, nx++);
        } else if (ni < 6) {
            INS("mov qword [rbp-%d], %s", off, int_regs[ni++]);
        }
    }

    int last_was_return = 0;
    for (int i = start + 1; i < end; i++) {
        const Tac *t = &list->items[i];
        char *line = tac_to_string(t);
        if (t->kind != T_LABEL) INS("; %s", line);
        free(line);
        last_was_return = 0;
        switch (t->kind) {
        case T_ASSIGN: gen_assign(t); break;
        case T_BINARY: gen_binary(t); break;
        case T_UNARY: gen_unary(t); break;
        case T_LABEL: emitf(&text, ".%s:", t->res); break;
        case T_GOTO: INS("jmp .%s", t->res); break;
        case T_IFFALSE:
            if (is_double(t->a1)) {
                load_dbl("xmm0", t->a1);
                INS("pxor xmm1, xmm1");
                INS("ucomisd xmm0, xmm1");
            } else {
                load_int("rax", t->a1);
                INS("cmp rax, 0");
            }
            INS("je .%s", t->res);
            break;
        case T_PARAM: strlist_add(&pending_params, t->a1); break;
        case T_CALL: gen_call(t); break;
        case T_RETURN:
            if (t->a1) {
                if (type_is_floating(func_type)) load_dbl("xmm0", t->a1);
                else load_int("rax", t->a1);
            }
            if (i + 1 < end) {
                INS("jmp .return");
                needs_return_label = 1;
            }
            last_was_return = 1;
            break;
        case T_PRINT: gen_print(t); break;
        case T_READ: gen_read(t); break;
        default: break;
        }
    }
    if (!last_was_return && !strcmp(func_name, "main")) INS("xor eax, eax");
    if (needs_return_label) emitf(&text, ".return:");
    INS("mov rsp, rbp");
    INS("pop rbp");
    INS("ret");
    return end;
}

static void gen_global(const Tac *t)
{
    int f;
    long i;
    double d;
    int dbl = type_is_floating(t->type);
    if (t->a1 && is_string_literal(t->a1)) {
        emitf(&data, "    %s dq %s", t->res, string_label(t->a1));
    } else if (t->a1 && const_value(t->a1, &f, &i, &d)) {
        if (dbl) {
            char *s = nasm_float(f ? d : (double)i);
            emitf(&data, "    %s dq %s", t->res, s);
            free(s);
        } else {
            emitf(&data, "    %s dq %ld", t->res, f ? (long)d : i);
        }
    } else {
        emitf(&data, "    %s dq %s", t->res, dbl ? "0.0" : "0");
    }
}

void codegen(const TacList *list)
{
    text.count = rodata.count = data.count = 0;
    string_values.count = float_values.count = 0;
    used_fmt_ld = used_fmt_c = used_fmt_s = used_fmt_g = used_in_ld = used_in_lf = used_in_c = used_bool = 0;
    used_printf = used_scanf = used_putchar = 0;

    for (int i = 0; i < list->count; i++) {
        const Tac *t = &list->items[i];
        if (t->kind == T_GLOBAL) gen_global(t);
        else if (t->kind == T_FUNC) i = gen_function(list, i);
    }

    if (used_fmt_ld) emitf(&rodata, "    fmt_ld db \"%%ld\", 0");
    if (used_fmt_c) emitf(&rodata, "    fmt_c db \"%%c\", 0");
    if (used_fmt_s) emitf(&rodata, "    fmt_s db \"%%s\", 0");
    if (used_fmt_g) emitf(&rodata, "    fmt_g db \"%%g\", 0");
    if (used_in_ld) emitf(&rodata, "    in_ld db \"%%ld\", 0");
    if (used_in_lf) emitf(&rodata, "    in_lf db \"%%lf\", 0");
    if (used_in_c) emitf(&rodata, "    in_c db \" %%c\", 0");
    if (used_bool) {
        emitf(&rodata, "    str_true db \"true\", 0");
        emitf(&rodata, "    str_false db \"false\", 0");
    }

    g_asm.count = 0;
    emitf(&g_asm, "; Hexafold x86-64 output (NASM syntax, System V ABI)");
    emitf(&g_asm, "global main");
    if (used_printf) emitf(&g_asm, "extern printf");
    if (used_scanf) emitf(&g_asm, "extern scanf");
    if (used_putchar) emitf(&g_asm, "extern putchar");
    if (rodata.count) {
        emitf(&g_asm, "");
        emitf(&g_asm, "section .rodata");
        for (int i = 0; i < rodata.count; i++) strlist_add(&g_asm, rodata.items[i]);
    }
    if (data.count) {
        emitf(&g_asm, "");
        emitf(&g_asm, "section .data");
        for (int i = 0; i < data.count; i++) strlist_add(&g_asm, data.items[i]);
    }
    emitf(&g_asm, "");
    emitf(&g_asm, "section .text");
    for (int i = 0; i < text.count; i++) strlist_add(&g_asm, text.items[i]);
}
