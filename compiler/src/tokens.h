#ifndef TOKENS_H
#define TOKENS_H

#include "common.h"

typedef enum {
    TK_KEYWORD,
    TK_IDENTIFIER,
    TK_INT_LITERAL,
    TK_FLOAT_LITERAL,
    TK_CHAR_LITERAL,
    TK_STRING_LITERAL,
    TK_OPERATOR,
    TK_PUNCTUATOR,
    TK_PREPROCESSOR,
    TK_TYPE_COUNT
} TokenType;

typedef struct {
    int index;
    int line;
    int col;
    TokenType type;
    int code;
    char *lexeme;
} Token;

typedef struct {
    Token *items;
    int count;
    int cap;
} TokenList;

extern TokenList g_tokens;
extern ErrorList g_lex_errors;

const char *token_type_name(TokenType type);
int token_emit(TokenType type, int code, const char *text, int line, int col);
void lex_error(int line, const char *fmt, ...);

#endif
