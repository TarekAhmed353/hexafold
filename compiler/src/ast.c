#include "ast.h"
#include "json.h"

Node *ast_root = NULL;

static const char *kind_names[] = {
    "Program", "Directive", "Class", "Members", "Function", "Params", "Param",
    "Block", "VarDecl", "Declarator", "If", "While", "For", "Return", "Break",
    "Continue", "ExprStmt", "Empty", "Cout", "Cin", "Endl", "Println", "Print",
    "Assign", "BinaryOp", "UnaryOp", "AddressOf", "PrefixOp", "PostfixOp",
    "Call", "Args", "Identifier", "IntLiteral", "FloatLiteral", "CharLiteral",
    "StringLiteral", "BoolLiteral"
};

Node *node0(NodeKind kind, const char *text, int line)
{
    Node *n = xmalloc(sizeof(Node));
    n->kind = kind;
    n->text = xstrdup(text);
    n->line = line;
    return n;
}

Node *append(Node *list, Node *child)
{
    if (!list || !child) return list;
    if (list->count == list->cap) {
        list->cap = list->cap ? list->cap * 2 : 4;
        list->children = xrealloc(list->children, sizeof(Node *) * (size_t)list->cap);
    }
    list->children[list->count++] = child;
    return list;
}

Node *node1(NodeKind kind, const char *text, int line, Node *a)
{
    return append(node0(kind, text, line), a);
}

Node *node2(NodeKind kind, const char *text, int line, Node *a, Node *b)
{
    return append(node1(kind, text, line, a), b);
}

Node *node3(NodeKind kind, const char *text, int line, Node *a, Node *b, Node *c)
{
    return append(node2(kind, text, line, a, b), c);
}

Node *node4(NodeKind kind, const char *text, int line, Node *a, Node *b, Node *c, Node *d)
{
    return append(node3(kind, text, line, a, b, c), d);
}

Node *typed(Node *n, const char *dtype)
{
    if (n) n->dtype = xstrdup(dtype);
    return n;
}

Node *at_line(Node *n, int line)
{
    if (n) n->line = line;
    return n;
}

const char *node_kind_name(NodeKind kind)
{
    return kind_names[kind];
}

char *node_label(Node *n)
{
    const char *name = kind_names[n->kind];
    if (n->dtype && n->text) return str_printf("%s: %s %s", name, n->dtype, n->text);
    if (n->dtype) return str_printf("%s: %s", name, n->dtype);
    if (n->text) return str_printf("%s: %s", name, n->text);
    return xstrdup(name);
}

void ast_to_json(Node *n)
{
    if (!n) {
        json_null();
        return;
    }
    char *label = node_label(n);
    json_begin_object();
    json_kv_string("label", label);
    json_kv_int("line", n->line);
    json_key("children");
    json_begin_array();
    for (int i = 0; i < n->count; i++) ast_to_json(n->children[i]);
    json_end_array();
    json_end_object();
    free(label);
}
