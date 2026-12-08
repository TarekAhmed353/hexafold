#include "tokens.h"

TokenList g_tokens;
ErrorList g_lex_errors;

static const char *type_names[TK_TYPE_COUNT] = {
    "KEYWORD",
    "IDENTIFIER",
    "INT_LITERAL",
    "FLOAT_LITERAL",
    "CHAR_LITERAL",
    "STRING_LITERAL",
    "OPERATOR",
    "PUNCTUATOR",
    "PREPROCESSOR",
};

const char *token_type_name(TokenType type)
{
    if (type < 0 || type >= TK_TYPE_COUNT) return "UNKNOWN";
    return type_names[type];
}

int token_emit(TokenType type, int code, const char *text, int line, int col)
{
    if (g_tokens.count == g_tokens.cap) {
        g_tokens.cap = g_tokens.cap ? g_tokens.cap * 2 : 256;
        g_tokens.items = xrealloc(g_tokens.items, sizeof(Token) * (size_t)g_tokens.cap);
    }
    Token *t = &g_tokens.items[g_tokens.count++];
    t->index = g_tokens.count;
    t->line = line;
    t->col = col;
    t->type = type;
    t->code = code;
    t->lexeme = xstrdup(text);
    return code;
}

void lex_error(int line, const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    char *msg = str_vprintf(fmt, ap);
    va_end(ap);
    errors_add(&g_lex_errors, line, "%s", msg);
    free(msg);
}
