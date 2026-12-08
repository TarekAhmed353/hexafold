#ifndef AST_H
#define AST_H

#include "common.h"

typedef enum {
    N_PROGRAM,
    N_DIRECTIVE,
    N_CLASS,
    N_MEMBERS,
    N_FUNC,
    N_PARAMS,
    N_PARAM,
    N_BLOCK,
    N_VARDECL,
    N_DECLARATOR,
    N_IF,
    N_WHILE,
    N_FOR,
    N_RETURN,
    N_BREAK,
    N_CONTINUE,
    N_EXPR_STMT,
    N_EMPTY,
    N_COUT,
    N_CIN,
    N_ENDL,
    N_PRINTLN,
    N_PRINT,
    N_ASSIGN,
    N_BINOP,
    N_UNOP,
    N_ADDR,
    N_PREFIX,
    N_POSTFIX,
    N_CALL,
    N_ARGS,
    N_IDENT,
    N_INT,
    N_FLOAT,
    N_CHAR,
    N_STRING,
    N_BOOL
} NodeKind;

struct Symbol;

typedef struct Node {
    NodeKind kind;
    char *text;
    char *dtype;
    int line;
    struct Node **children;
    int count;
    int cap;
    char *etype;
    struct Symbol *sym;
} Node;

extern Node *ast_root;

Node *node0(NodeKind kind, const char *text, int line);
Node *node1(NodeKind kind, const char *text, int line, Node *a);
Node *node2(NodeKind kind, const char *text, int line, Node *a, Node *b);
Node *node3(NodeKind kind, const char *text, int line, Node *a, Node *b, Node *c);
Node *node4(NodeKind kind, const char *text, int line, Node *a, Node *b, Node *c, Node *d);
Node *append(Node *list, Node *child);
Node *typed(Node *n, const char *dtype);
Node *at_line(Node *n, int line);

const char *node_kind_name(NodeKind kind);
char *node_label(Node *n);
void ast_to_json(Node *n);

#endif
