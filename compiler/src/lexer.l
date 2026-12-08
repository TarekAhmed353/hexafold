%option noyywrap nounistd never-interactive
%option noinput nounput

%{
#include "tokens.h"
#include "ast.h"
#include "parser.tab.h"

static int line = 1;
static int col = 1;
static int tok_line = 1;
static int tok_col = 1;

static void advance(const char *text);

#define YY_USER_ACTION  tok_line = line; tok_col = col; advance(yytext);

#define KEYWORD(code)       return token_emit(TK_KEYWORD, code, yytext, tok_line, tok_col)
#define IDENTIFIER(code)    return token_emit(TK_IDENTIFIER, code, yytext, tok_line, tok_col)
#define OPERATOR(code)      return token_emit(TK_OPERATOR, code, yytext, tok_line, tok_col)
#define PUNCTUATOR(code)    return token_emit(TK_PUNCTUATOR, code, yytext, tok_line, tok_col)
#define LITERAL(type, code) return token_emit(type, code, yytext, tok_line, tok_col)
#define DIRECTIVE_TOKEN()   return token_emit(TK_PREPROCESSOR, DIRECTIVE, yytext, tok_line, tok_col)
%}

DIGIT       [0-9]
LETTER      [a-zA-Z_]
ID          {LETTER}({LETTER}|{DIGIT})*
EXPONENT    [eE][+-]?{DIGIT}+
WS          [ \t\r\f\v]

%x COMMENT

%%

 /* ---------- Directives (one token each) ---------- */

^{WS}*"#"[^\n]*                         { DIRECTIVE_TOKEN(); }
"using"{WS}+"namespace"{WS}+"std"{WS}*";" { DIRECTIVE_TOKEN(); }
"import"{WS}+[a-zA-Z0-9_.*]+{WS}*";"    { DIRECTIVE_TOKEN(); }

 /* ---------- Whitespace and comments ---------- */

{WS}+                       { }
\n                          { }
"//"[^\n]*                  { }
"/*"                        { BEGIN(COMMENT); }
<COMMENT>"*/"               { BEGIN(INITIAL); }
<COMMENT>[^*\n]+            { }
<COMMENT>"*"                { }
<COMMENT>\n                 { }
<COMMENT><<EOF>>            { lex_error(tok_line, "Unterminated comment"); BEGIN(INITIAL); return 0; }

 /* ---------- Keywords: types ---------- */

"int"                       { KEYWORD(KW_INT); }
"float"                     { KEYWORD(KW_FLOAT); }
"double"                    { KEYWORD(KW_DOUBLE); }
"char"                      { KEYWORD(KW_CHAR); }
"bool"                      { KEYWORD(KW_BOOL); }
"boolean"                   { KEYWORD(KW_BOOLEAN); }
"void"                      { KEYWORD(KW_VOID); }
"String"                    { KEYWORD(KW_STRING); }

 /* ---------- Keywords: control flow ---------- */

"if"                        { KEYWORD(KW_IF); }
"else"                      { KEYWORD(KW_ELSE); }
"while"                     { KEYWORD(KW_WHILE); }
"for"                       { KEYWORD(KW_FOR); }
"return"                    { KEYWORD(KW_RETURN); }
"break"                     { KEYWORD(KW_BREAK); }
"continue"                  { KEYWORD(KW_CONTINUE); }

 /* ---------- Keywords: values and Java class ---------- */

"true"                      { KEYWORD(KW_TRUE); }
"false"                     { KEYWORD(KW_FALSE); }
"class"                     { KEYWORD(KW_CLASS); }
"public"                    { KEYWORD(KW_PUBLIC); }
"private"                   { KEYWORD(KW_PRIVATE); }
"static"                    { KEYWORD(KW_STATIC); }

 /* ---------- Built-in input / output names ---------- */

"std::"?"cout"              { IDENTIFIER(KW_COUT); }
"std::"?"cin"               { IDENTIFIER(KW_CIN); }
"std::"?"endl"              { IDENTIFIER(KW_ENDL); }
"System.out.println"        { IDENTIFIER(KW_PRINTLN); }
"System.out.print"          { IDENTIFIER(KW_PRINT); }

 /* ---------- Literals ---------- */

{DIGIT}+"."{DIGIT}*{EXPONENT}?[fF]?    { LITERAL(TK_FLOAT_LITERAL, FLOAT_LIT); }
"."{DIGIT}+{EXPONENT}?[fF]?            { LITERAL(TK_FLOAT_LITERAL, FLOAT_LIT); }
{DIGIT}+{EXPONENT}[fF]?                { LITERAL(TK_FLOAT_LITERAL, FLOAT_LIT); }
{DIGIT}+                               { LITERAL(TK_INT_LITERAL, INT_LIT); }
\'([^'\\\n]|\\.)\'                     { LITERAL(TK_CHAR_LITERAL, CHAR_LIT); }
\"([^"\\\n]|\\.)*\"                    { LITERAL(TK_STRING_LITERAL, STRING_LIT); }

 /* ---------- Identifiers ---------- */

{ID}                        { IDENTIFIER(IDENT); }

 /* ---------- Operators (longest first) ---------- */

"++"                        { OPERATOR(OP_INC); }
"--"                        { OPERATOR(OP_DEC); }
"+="                        { OPERATOR(OP_ADD_ASSIGN); }
"-="                        { OPERATOR(OP_SUB_ASSIGN); }
"*="                        { OPERATOR(OP_MUL_ASSIGN); }
"/="                        { OPERATOR(OP_DIV_ASSIGN); }
"=="                        { OPERATOR(OP_EQ); }
"!="                        { OPERATOR(OP_NE); }
"<="                        { OPERATOR(OP_LE); }
">="                        { OPERATOR(OP_GE); }
"&&"                        { OPERATOR(OP_AND); }
"||"                        { OPERATOR(OP_OR); }
"<<"                        { OPERATOR(OP_SHL); }
">>"                        { OPERATOR(OP_SHR); }
"+"                         { OPERATOR('+'); }
"-"                         { OPERATOR('-'); }
"*"                         { OPERATOR('*'); }
"/"                         { OPERATOR('/'); }
"%"                         { OPERATOR('%'); }
"="                         { OPERATOR('='); }
"<"                         { OPERATOR('<'); }
">"                         { OPERATOR('>'); }
"!"                         { OPERATOR('!'); }
"&"                         { OPERATOR('&'); }
"|"                         { OPERATOR('|'); }
"^"                         { OPERATOR('^'); }
"~"                         { OPERATOR('~'); }
"?"                         { OPERATOR('?'); }
":"                         { OPERATOR(':'); }

 /* ---------- Punctuators ---------- */

"("                         { PUNCTUATOR('('); }
")"                         { PUNCTUATOR(')'); }
"{"                         { PUNCTUATOR('{'); }
"}"                         { PUNCTUATOR('}'); }
"["                         { PUNCTUATOR('['); }
"]"                         { PUNCTUATOR(']'); }
";"                         { PUNCTUATOR(';'); }
","                         { PUNCTUATOR(','); }
"."                         { PUNCTUATOR('.'); }

 /* ---------- Lexical errors ---------- */

{DIGIT}+{ID}                { lex_error(tok_line, "Invalid identifier '%s' (cannot start with a digit)", yytext); }
\"([^"\\\n]|\\.)*           { lex_error(tok_line, "Unterminated string literal"); }
\'([^'\\\n]|\\.)*\'         { lex_error(tok_line, "Invalid character literal %s", yytext); }
\'([^'\\\n]|\\.)*           { lex_error(tok_line, "Unterminated character literal"); }
.                           { lex_error(tok_line, "Invalid character '%s'", yytext); }

%%

static void advance(const char *text)
{
    for (const char *p = text; *p; p++) {
        if (*p == '\n') {
            line++;
            col = 1;
        } else {
            col++;
        }
    }
}
