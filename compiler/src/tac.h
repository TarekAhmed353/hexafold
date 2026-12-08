#ifndef TAC_H
#define TAC_H

#include "ast.h"

typedef enum {
    T_ASSIGN,
    T_BINARY,
    T_UNARY,
    T_LABEL,
    T_GOTO,
    T_IFFALSE,
    T_PARAM,
    T_CALL,
    T_RETURN,
    T_FUNC,
    T_ENDFUNC,
    T_PRINT,
    T_READ,
    T_GLOBAL
} TacKind;

typedef struct {
    TacKind kind;
    char *op;
    char *res;
    char *a1;
    char *a2;
    char *type;
    int dead;
} Tac;

typedef struct {
    Tac *items;
    int count;
    int cap;
} TacList;

typedef struct {
    char *func;
    char *name;
    char *type;
    int is_param;
} VarInfo;

typedef struct {
    VarInfo *items;
    int count;
    int cap;
} VarTable;

extern TacList g_tac;
extern VarTable g_vars;

void tac_generate(Node *root);
char *tac_to_string(const Tac *t);
void tac_quad(const Tac *t, const char **op, const char **a1, const char **a2, const char **res);
TacList tac_copy(const TacList *list);
void tac_push(TacList *list, Tac t);
int is_temp(const char *s);
int is_constant(const char *s);
int const_value(const char *s, int *is_float, long *ival, double *dval);
const char *var_type(const char *func, const char *name);
void var_add(const char *func, const char *name, const char *type, int is_param);

#endif
