#include "optimizer.h"

StrList g_opt_changes;

typedef struct {
    char *name;
    char *value;
} ConstEntry;

static ConstEntry *consts;
static int const_count;
static int const_cap;

static void note(const char *kind, const Tac *before, const Tac *after)
{
    char *a = tac_to_string(before);
    if (after) {
        char *b = tac_to_string(after);
        char *msg = str_printf("%s: %s -> %s", kind, a, b);
        strlist_add(&g_opt_changes, msg);
        free(msg);
        free(b);
    } else {
        char *msg = str_printf("%s: removed '%s'", kind, a);
        strlist_add(&g_opt_changes, msg);
        free(msg);
    }
    free(a);
}

static void consts_clear(void)
{
    const_count = 0;
}

static const char *consts_get(const char *name)
{
    if (!name) return NULL;
    for (int i = 0; i < const_count; i++)
        if (!strcmp(consts[i].name, name)) return consts[i].value;
    return NULL;
}

static void consts_kill(const char *name)
{
    if (!name) return;
    for (int i = 0; i < const_count; i++) {
        if (!strcmp(consts[i].name, name)) {
            consts[i] = consts[--const_count];
            return;
        }
    }
}

static void consts_set(const char *name, const char *value)
{
    consts_kill(name);
    if (const_count == const_cap) {
        const_cap = const_cap ? const_cap * 2 : 32;
        consts = xrealloc(consts, sizeof(ConstEntry) * (size_t)const_cap);
    }
    consts[const_count].name = xstrdup(name);
    consts[const_count].value = xstrdup(value);
    const_count++;
}

static char *format_number(int is_float, long ival, double dval)
{
    if (!is_float) return str_printf("%ld", ival);
    char *s = str_printf("%.15g", dval);
    if (!strchr(s, '.') && !strchr(s, 'e') && !strchr(s, 'n') && !strchr(s, 'i')) {
        char *t = str_printf("%s.0", s);
        free(s);
        return t;
    }
    return s;
}

static char *fold_binary(const char *op, const char *a, const char *b)
{
    int fa, fb;
    long ia, ib;
    double da, db;
    if (!const_value(a, &fa, &ia, &da) || !const_value(b, &fb, &ib, &db)) return NULL;
    int fl = fa || fb;
    if (!strcmp(op, "+")) return format_number(fl, ia + ib, da + db);
    if (!strcmp(op, "-")) return format_number(fl, ia - ib, da - db);
    if (!strcmp(op, "*")) return format_number(fl, ia * ib, da * db);
    if (!strcmp(op, "/")) {
        if (fl ? db == 0.0 : ib == 0) return NULL;
        return format_number(fl, fl ? 0 : ia / ib, da / db);
    }
    if (!strcmp(op, "%")) {
        if (fl || ib == 0) return NULL;
        return format_number(0, ia % ib, 0);
    }
    if (!strcmp(op, "**")) {
        if (fl || ib < 0 || ib > 62) return NULL;
        long r = 1;
        for (long k = 0; k < ib; k++) r *= ia;
        return format_number(0, r, 0);
    }
    int r;
    if (!strcmp(op, "<")) r = fl ? da < db : ia < ib;
    else if (!strcmp(op, ">")) r = fl ? da > db : ia > ib;
    else if (!strcmp(op, "<=")) r = fl ? da <= db : ia <= ib;
    else if (!strcmp(op, ">=")) r = fl ? da >= db : ia >= ib;
    else if (!strcmp(op, "==")) r = fl ? da == db : ia == ib;
    else if (!strcmp(op, "!=")) r = fl ? da != db : ia != ib;
    else if (!strcmp(op, "&&")) r = (fl ? da != 0 : ia != 0) && (fl ? db != 0 : ib != 0);
    else if (!strcmp(op, "||")) r = (fl ? da != 0 : ia != 0) || (fl ? db != 0 : ib != 0);
    else return NULL;
    return str_printf("%d", r);
}

static char *fold_unary(const char *op, const char *a)
{
    int f;
    long i;
    double d;
    if (!const_value(a, &f, &i, &d)) return NULL;
    if (!strcmp(op, "-")) return format_number(f, -i, -d);
    if (!strcmp(op, "!")) return str_printf("%d", f ? d == 0.0 : i == 0);
    return NULL;
}

static int const_equals(const char *s, double v)
{
    int f;
    long i;
    double d;
    if (!const_value(s, &f, &i, &d)) return 0;
    return f ? d == v : (double)i == v;
}

static void to_assign(Tac *t, const char *value)
{
    t->kind = T_ASSIGN;
    t->a1 = xstrdup(value);
    t->a2 = NULL;
    t->op = NULL;
}

static int substitute(Tac *t, char **slot)
{
    const char *v = consts_get(*slot);
    if (!v) return 0;
    Tac before = *t;
    char *old = *slot;
    *slot = xstrdup(v);
    note("Constant propagation", &before, t);
    (void)old;
    return 1;
}

static int pass_propagate_fold(TacList *list)
{
    int changed = 0;
    consts_clear();
    for (int i = 0; i < list->count; i++) {
        Tac *t = &list->items[i];
        if (t->dead) continue;
        switch (t->kind) {
        case T_LABEL:
        case T_FUNC:
        case T_ENDFUNC:
            consts_clear();
            break;
        case T_ASSIGN:
            changed |= substitute(t, &t->a1);
            if (is_constant(t->a1)) consts_set(t->res, t->a1);
            else consts_kill(t->res);
            break;
        case T_BINARY: {
            changed |= substitute(t, &t->a1);
            changed |= substitute(t, &t->a2);
            Tac before = *t;
            char *folded = fold_binary(t->op, t->a1, t->a2);
            if (folded) {
                to_assign(t, folded);
                note("Constant folding", &before, t);
                changed = 1;
            } else if (!strcmp(t->op, "*") && (const_equals(t->a2, 1) || const_equals(t->a1, 1))) {
                to_assign(t, const_equals(t->a2, 1) ? before.a1 : before.a2);
                note("Algebraic simplification", &before, t);
                changed = 1;
            } else if (!strcmp(t->op, "*") && (const_equals(t->a2, 0) || const_equals(t->a1, 0))) {
                to_assign(t, "0");
                note("Algebraic simplification", &before, t);
                changed = 1;
            } else if (!strcmp(t->op, "+") && (const_equals(t->a2, 0) || const_equals(t->a1, 0))
                       && strcmp(t->type ? t->type : "", "string")) {
                to_assign(t, const_equals(t->a2, 0) ? before.a1 : before.a2);
                note("Algebraic simplification", &before, t);
                changed = 1;
            } else if ((!strcmp(t->op, "-") && const_equals(t->a2, 0)) || (!strcmp(t->op, "/") && const_equals(t->a2, 1))) {
                to_assign(t, before.a1);
                note("Algebraic simplification", &before, t);
                changed = 1;
            }
            if (t->kind == T_ASSIGN && !strcmp(t->a1, t->res)) {
                Tac self = *t;
                note("Algebraic simplification", &self, NULL);
                t->dead = 1;
                consts_kill(t->res);
            } else if (t->kind == T_ASSIGN && is_constant(t->a1)) {
                consts_set(t->res, t->a1);
            } else {
                consts_kill(t->res);
            }
            break;
        }
        case T_UNARY: {
            if (strcmp(t->op, "&")) {
                changed |= substitute(t, &t->a1);
                Tac before = *t;
                char *folded = fold_unary(t->op, t->a1);
                if (folded) {
                    to_assign(t, folded);
                    note("Constant folding", &before, t);
                    changed = 1;
                    consts_set(t->res, t->a1);
                    break;
                }
            } else {
                consts_kill(t->a1);
            }
            consts_kill(t->res);
            break;
        }
        case T_IFFALSE: {
            changed |= substitute(t, &t->a1);
            int f;
            long iv;
            double dv;
            if (const_value(t->a1, &f, &iv, &dv)) {
                Tac before = *t;
                int truthy = f ? dv != 0.0 : iv != 0;
                if (truthy) {
                    note("Constant condition", &before, NULL);
                    t->dead = 1;
                } else {
                    t->kind = T_GOTO;
                    t->a1 = NULL;
                    note("Constant condition", &before, t);
                }
                changed = 1;
            }
            consts_clear();
            break;
        }
        case T_GOTO:
            consts_clear();
            break;
        case T_PARAM:
        case T_RETURN:
        case T_PRINT:
            if (t->a1) changed |= substitute(t, &t->a1);
            break;
        case T_CALL:
            consts_clear();
            break;
        case T_READ:
            consts_kill(t->res);
            break;
        default:
            break;
        }
    }
    return changed;
}

static int count_uses(TacList *list, int from, const char *name)
{
    int n = 0;
    for (int i = from; i < list->count; i++) {
        Tac *t = &list->items[i];
        if (t->dead) continue;
        if (t->kind == T_ENDFUNC) break;
        if (t->a1 && !strcmp(t->a1, name)) n++;
        if (t->a2 && !strcmp(t->a2, name) && t->kind != T_CALL) n++;
    }
    return n;
}

static int function_start(TacList *list, int i)
{
    while (i > 0 && list->items[i].kind != T_FUNC) i--;
    return i;
}

static int next_live(TacList *list, int i)
{
    for (int j = i + 1; j < list->count; j++)
        if (!list->items[j].dead) return j;
    return -1;
}

static int pass_copy(TacList *list)
{
    int changed = 0;
    for (int i = 0; i < list->count; i++) {
        Tac *t = &list->items[i];
        if (t->dead || !is_temp(t->res)) continue;
        if (t->kind != T_BINARY && t->kind != T_UNARY && t->kind != T_ASSIGN && t->kind != T_CALL) continue;
        int j = next_live(list, i);
        if (j < 0) continue;
        Tac *u = &list->items[j];
        if (u->kind != T_ASSIGN || !u->a1 || strcmp(u->a1, t->res)) continue;
        if (count_uses(list, function_start(list, i), t->res) != 1) continue;
        Tac before = *t;
        char *msg_a = tac_to_string(&before);
        char *msg_b = tac_to_string(u);
        t->res = xstrdup(u->res);
        char *msg_c = tac_to_string(t);
        char *msg = str_printf("Copy propagation: %s; %s -> %s", msg_a, msg_b, msg_c);
        strlist_add(&g_opt_changes, msg);
        free(msg);
        free(msg_a);
        free(msg_b);
        free(msg_c);
        u->dead = 1;
        changed = 1;
    }
    return changed;
}

static int pass_dead_code(TacList *list)
{
    int changed = 0;
    for (int i = 0; i < list->count; i++) {
        Tac *t = &list->items[i];
        if (t->dead) continue;
        if (t->kind == T_GOTO || t->kind == T_RETURN) {
            const char *why = t->kind == T_GOTO ? "Dead code after goto" : "Dead code after return";
            for (int j = i + 1; j < list->count; j++) {
                Tac *u = &list->items[j];
                if (u->dead) continue;
                if (u->kind == T_LABEL || u->kind == T_ENDFUNC || u->kind == T_FUNC) break;
                note(why, u, NULL);
                u->dead = 1;
                changed = 1;
            }
        }
        if (t->kind == T_GOTO) {
            int j = next_live(list, i);
            if (j >= 0 && list->items[j].kind == T_LABEL && !strcmp(list->items[j].res, t->res)) {
                note("Redundant jump", t, NULL);
                t->dead = 1;
                changed = 1;
            }
        }
    }
    return changed;
}

static int pass_unused_temps(TacList *list)
{
    int changed = 0;
    for (int i = 0; i < list->count; i++) {
        Tac *t = &list->items[i];
        if (t->dead || !is_temp(t->res)) continue;
        if (t->kind != T_ASSIGN && t->kind != T_BINARY && t->kind != T_UNARY && t->kind != T_CALL) continue;
        if (count_uses(list, function_start(list, i), t->res) > 0) continue;
        if (t->kind == T_CALL) {
            Tac before = *t;
            t->res = NULL;
            note("Unused temporary", &before, t);
        } else {
            note("Unused temporary", t, NULL);
            t->dead = 1;
        }
        changed = 1;
    }
    return changed;
}

static TacList compact(TacList *list)
{
    TacList out = {0};
    for (int i = 0; i < list->count; i++)
        if (!list->items[i].dead) tac_push(&out, list->items[i]);
    return out;
}

TacList optimize(const TacList *input)
{
    TacList list = tac_copy(input);
    for (int round = 0; round < 12; round++) {
        int changed = 0;
        changed |= pass_propagate_fold(&list);
        changed |= pass_dead_code(&list);
        changed |= pass_copy(&list);
        changed |= pass_unused_temps(&list);
        TacList next = compact(&list);
        free(list.items);
        list = next;
        if (!changed) break;
    }
    return list;
}
