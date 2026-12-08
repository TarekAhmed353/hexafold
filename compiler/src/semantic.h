#ifndef SEMANTIC_H
#define SEMANTIC_H

#include "ast.h"
#include "symtab.h"

extern ErrorList g_semantic_errors;

void semantic_check(Node *root);
const char *type_norm(const char *type);
int type_is_floating(const char *type);

#endif
