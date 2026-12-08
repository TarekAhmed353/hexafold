%{
#include "common.h"
#include "tokens.h"
#include "ast.h"

ErrorList g_syntax_errors;

int parser_lex(void);
void yyerror(const char *message);
#define yylex parser_lex
%}

%code requires {
#include "ast.h"
}

%define parse.error custom
%locations
%expect 0

%union {
    char *str;
    Node *node;
}

/* ---------- Tokens with a value ---------- */

%token <str> IDENT       "identifier"
%token <str> INT_LIT     "integer literal"
%token <str> FLOAT_LIT   "float literal"
%token <str> CHAR_LIT    "character literal"
%token <str> STRING_LIT  "string literal"
%token <str> DIRECTIVE   "directive"

/* ---------- Keywords ---------- */

%token KW_INT "int"  KW_FLOAT "float"  KW_DOUBLE "double"  KW_CHAR "char"
%token KW_BOOL "bool"  KW_BOOLEAN "boolean"  KW_VOID "void"  KW_STRING "String"
%token KW_IF "if"  KW_ELSE "else"  KW_WHILE "while"  KW_FOR "for"
%token KW_RETURN "return"  KW_BREAK "break"  KW_CONTINUE "continue"
%token KW_TRUE "true"  KW_FALSE "false"
%token KW_CLASS "class"  KW_PUBLIC "public"  KW_PRIVATE "private"  KW_STATIC "static"
%token KW_COUT "cout"  KW_CIN "cin"  KW_ENDL "endl"
%token KW_PRINTLN "System.out.println"  KW_PRINT "System.out.print"

/* ---------- Multi-character operators ---------- */

%token OP_INC "++"  OP_DEC "--"
%token OP_ADD_ASSIGN "+="  OP_SUB_ASSIGN "-="  OP_MUL_ASSIGN "*="  OP_DIV_ASSIGN "/="
%token OP_EQ "=="  OP_NE "!="  OP_LE "<="  OP_GE ">="
%token OP_AND "&&"  OP_OR "||"  OP_SHL "<<"  OP_SHR ">>"

/* ---------- Precedence: lowest first ---------- */

%right '=' OP_ADD_ASSIGN OP_SUB_ASSIGN OP_MUL_ASSIGN OP_DIV_ASSIGN
%left  OP_OR
%left  OP_AND
%left  OP_EQ OP_NE
%left  '<' '>' OP_LE OP_GE
%left  '+' '-'
%left  '*' '/' '%'
%right '!' UMINUS
%nonassoc LOWER_THAN_ELSE
%nonassoc KW_ELSE

%type <str>  type_spec
%type <node> program external_list external class_decl member_list member
%type <node> function params param_list param block stmt_list stmt
%type <node> decl_stmt init_list init_decl if_stmt while_stmt for_stmt for_init opt_expr
%type <node> return_stmt output_stmt cout_list cout_item input_stmt cin_list
%type <node> expr args arg_list

%%

/* ================= Program structure ================= */

program
    : external_list                                 { ast_root = $1; $$ = $1; }
    ;

external_list
    : %empty                                        { $$ = node0(N_PROGRAM, NULL, 1); }
    | external_list external                        { $$ = append($1, $2); }
    ;

external
    : DIRECTIVE                                     { $$ = node0(N_DIRECTIVE, $1, @1.first_line); }
    | function                                      { $$ = $1; }
    | decl_stmt                                     { $$ = $1; }
    | class_decl                                    { $$ = $1; }
    | error ';'                                     { $$ = NULL; yyerrok; }
    | error '}'                                     { $$ = NULL; yyerrok; }
    ;

/* ================= Java class ================= */

class_decl
    : modifiers KW_CLASS IDENT '{' member_list '}'  { $$ = node1(N_CLASS, $3, @3.first_line, $5); }
    | KW_CLASS IDENT '{' member_list '}'            { $$ = node1(N_CLASS, $2, @2.first_line, $4); }
    ;

modifiers
    : modifier
    | modifiers modifier
    ;

modifier
    : KW_PUBLIC
    | KW_PRIVATE
    | KW_STATIC
    ;

member_list
    : %empty                                        { $$ = node0(N_MEMBERS, NULL, @$.first_line); }
    | member_list member                            { $$ = append($1, $2); }
    ;

member
    : modifiers function                            { $$ = $2; }
    | function                                      { $$ = $1; }
    | modifiers decl_stmt                           { $$ = $2; }
    | decl_stmt                                     { $$ = $1; }
    | error ';'                                     { $$ = NULL; yyerrok; }
    ;

/* ================= Functions ================= */

function
    : type_spec IDENT '(' params ')' block          { $$ = typed(node2(N_FUNC, $2, @2.first_line, $4, $6), $1); }
    ;

params
    : %empty                                        { $$ = node0(N_PARAMS, NULL, @$.first_line); }
    | KW_VOID                                       { $$ = node0(N_PARAMS, NULL, @1.first_line); }
    | param_list                                    { $$ = $1; }
    ;

param_list
    : param                                         { $$ = node1(N_PARAMS, NULL, @1.first_line, $1); }
    | param_list ',' param                          { $$ = append($1, $3); }
    ;

param
    : type_spec IDENT                               { $$ = typed(node0(N_PARAM, $2, @2.first_line), $1); }
    | type_spec '[' ']' IDENT                       { $$ = typed(node0(N_PARAM, $4, @4.first_line), str_printf("%s[]", $1)); }
    | type_spec IDENT '[' ']'                       { $$ = typed(node0(N_PARAM, $2, @2.first_line), str_printf("%s[]", $1)); }
    ;

type_spec
    : KW_INT                                        { $$ = "int"; }
    | KW_FLOAT                                      { $$ = "float"; }
    | KW_DOUBLE                                     { $$ = "double"; }
    | KW_CHAR                                       { $$ = "char"; }
    | KW_BOOL                                       { $$ = "bool"; }
    | KW_BOOLEAN                                    { $$ = "boolean"; }
    | KW_VOID                                       { $$ = "void"; }
    | KW_STRING                                     { $$ = "String"; }
    ;

/* ================= Statements ================= */

block
    : '{' stmt_list '}'                             { $$ = at_line($2, @1.first_line); }
    ;

stmt_list
    : %empty                                        { $$ = node0(N_BLOCK, NULL, @$.first_line); }
    | stmt_list stmt                                { $$ = append($1, $2); }
    ;

stmt
    : decl_stmt                                     { $$ = $1; }
    | expr ';'                                      { $$ = node1(N_EXPR_STMT, NULL, @1.first_line, $1); }
    | if_stmt                                       { $$ = $1; }
    | while_stmt                                    { $$ = $1; }
    | for_stmt                                      { $$ = $1; }
    | return_stmt                                   { $$ = $1; }
    | KW_BREAK ';'                                  { $$ = node0(N_BREAK, NULL, @1.first_line); }
    | KW_CONTINUE ';'                               { $$ = node0(N_CONTINUE, NULL, @1.first_line); }
    | block                                         { $$ = $1; }
    | output_stmt                                   { $$ = $1; }
    | input_stmt                                    { $$ = $1; }
    | ';'                                           { $$ = node0(N_EMPTY, NULL, @1.first_line); }
    | error ';'                                     { $$ = NULL; yyerrok; }
    ;

decl_stmt
    : type_spec init_list ';'                       { $$ = typed(at_line($2, @1.first_line), $1); }
    ;

init_list
    : init_decl                                     { $$ = node1(N_VARDECL, NULL, @1.first_line, $1); }
    | init_list ',' init_decl                       { $$ = append($1, $3); }
    ;

init_decl
    : IDENT                                         { $$ = node0(N_DECLARATOR, $1, @1.first_line); }
    | IDENT '=' expr                                { $$ = node1(N_DECLARATOR, $1, @1.first_line, $3); }
    ;

if_stmt
    : KW_IF '(' expr ')' stmt %prec LOWER_THAN_ELSE { $$ = node2(N_IF, NULL, @1.first_line, $3, $5); }
    | KW_IF '(' expr ')' stmt KW_ELSE stmt          { $$ = node3(N_IF, NULL, @1.first_line, $3, $5, $7); }
    | KW_IF '(' expr error stmt %prec LOWER_THAN_ELSE { $$ = node2(N_IF, NULL, @1.first_line, $3, $5); yyerrok; }
    ;

while_stmt
    : KW_WHILE '(' expr ')' stmt                    { $$ = node2(N_WHILE, NULL, @1.first_line, $3, $5); }
    | KW_WHILE '(' expr error stmt                  { $$ = node2(N_WHILE, NULL, @1.first_line, $3, $5); yyerrok; }
    ;

for_stmt
    : KW_FOR '(' for_init ';' opt_expr ';' opt_expr ')' stmt
                                                    { $$ = node4(N_FOR, NULL, @1.first_line, $3, $5, $7, $9); }
    ;

for_init
    : %empty                                        { $$ = node0(N_EMPTY, NULL, @$.first_line); }
    | expr                                          { $$ = node1(N_EXPR_STMT, NULL, @1.first_line, $1); }
    | type_spec init_list                           { $$ = typed($2, $1); }
    ;

opt_expr
    : %empty                                        { $$ = node0(N_EMPTY, NULL, @$.first_line); }
    | expr                                          { $$ = $1; }
    ;

return_stmt
    : KW_RETURN ';'                                 { $$ = node0(N_RETURN, NULL, @1.first_line); }
    | KW_RETURN expr ';'                            { $$ = node1(N_RETURN, NULL, @1.first_line, $2); }
    ;

/* ================= Input and output ================= */

output_stmt
    : KW_COUT cout_list ';'                         { $$ = at_line($2, @1.first_line); }
    | KW_PRINTLN '(' ')' ';'                        { $$ = node0(N_PRINTLN, NULL, @1.first_line); }
    | KW_PRINTLN '(' expr ')' ';'                   { $$ = node1(N_PRINTLN, NULL, @1.first_line, $3); }
    | KW_PRINT '(' expr ')' ';'                     { $$ = node1(N_PRINT, NULL, @1.first_line, $3); }
    ;

cout_list
    : OP_SHL cout_item                              { $$ = node1(N_COUT, NULL, @1.first_line, $2); }
    | cout_list OP_SHL cout_item                    { $$ = append($1, $3); }
    ;

cout_item
    : expr                                          { $$ = $1; }
    | KW_ENDL                                       { $$ = node0(N_ENDL, NULL, @1.first_line); }
    ;

input_stmt
    : KW_CIN cin_list ';'                           { $$ = at_line($2, @1.first_line); }
    ;

cin_list
    : OP_SHR IDENT                                  { $$ = node1(N_CIN, NULL, @1.first_line, node0(N_IDENT, $2, @2.first_line)); }
    | cin_list OP_SHR IDENT                         { $$ = append($1, node0(N_IDENT, $3, @3.first_line)); }
    ;

/* ================= Expressions ================= */

expr
    : IDENT '=' expr                                { $$ = node2(N_ASSIGN, "=",  @2.first_line, node0(N_IDENT, $1, @1.first_line), $3); }
    | IDENT OP_ADD_ASSIGN expr                      { $$ = node2(N_ASSIGN, "+=", @2.first_line, node0(N_IDENT, $1, @1.first_line), $3); }
    | IDENT OP_SUB_ASSIGN expr                      { $$ = node2(N_ASSIGN, "-=", @2.first_line, node0(N_IDENT, $1, @1.first_line), $3); }
    | IDENT OP_MUL_ASSIGN expr                      { $$ = node2(N_ASSIGN, "*=", @2.first_line, node0(N_IDENT, $1, @1.first_line), $3); }
    | IDENT OP_DIV_ASSIGN expr                      { $$ = node2(N_ASSIGN, "/=", @2.first_line, node0(N_IDENT, $1, @1.first_line), $3); }
    | expr OP_OR expr                               { $$ = node2(N_BINOP, "||", @2.first_line, $1, $3); }
    | expr OP_AND expr                              { $$ = node2(N_BINOP, "&&", @2.first_line, $1, $3); }
    | expr OP_EQ expr                               { $$ = node2(N_BINOP, "==", @2.first_line, $1, $3); }
    | expr OP_NE expr                               { $$ = node2(N_BINOP, "!=", @2.first_line, $1, $3); }
    | expr '<' expr                                 { $$ = node2(N_BINOP, "<",  @2.first_line, $1, $3); }
    | expr '>' expr                                 { $$ = node2(N_BINOP, ">",  @2.first_line, $1, $3); }
    | expr OP_LE expr                               { $$ = node2(N_BINOP, "<=", @2.first_line, $1, $3); }
    | expr OP_GE expr                               { $$ = node2(N_BINOP, ">=", @2.first_line, $1, $3); }
    | expr '+' expr                                 { $$ = node2(N_BINOP, "+",  @2.first_line, $1, $3); }
    | expr '-' expr                                 { $$ = node2(N_BINOP, "-",  @2.first_line, $1, $3); }
    | expr '*' expr                                 { $$ = node2(N_BINOP, "*",  @2.first_line, $1, $3); }
    | expr '/' expr                                 { $$ = node2(N_BINOP, "/",  @2.first_line, $1, $3); }
    | expr '%' expr                                 { $$ = node2(N_BINOP, "%",  @2.first_line, $1, $3); }
    | '-' expr %prec UMINUS                         { $$ = node1(N_UNOP, "-", @1.first_line, $2); }
    | '!' expr                                      { $$ = node1(N_UNOP, "!", @1.first_line, $2); }
    | '&' IDENT                                     { $$ = node1(N_ADDR, "&", @1.first_line, node0(N_IDENT, $2, @2.first_line)); }
    | OP_INC IDENT                                  { $$ = node1(N_PREFIX, "++", @1.first_line, node0(N_IDENT, $2, @2.first_line)); }
    | OP_DEC IDENT                                  { $$ = node1(N_PREFIX, "--", @1.first_line, node0(N_IDENT, $2, @2.first_line)); }
    | IDENT OP_INC                                  { $$ = node1(N_POSTFIX, "++", @1.first_line, node0(N_IDENT, $1, @1.first_line)); }
    | IDENT OP_DEC                                  { $$ = node1(N_POSTFIX, "--", @1.first_line, node0(N_IDENT, $1, @1.first_line)); }
    | IDENT '(' args ')'                            { $$ = at_line(append(node0(N_CALL, $1, @1.first_line), $3), @1.first_line); }
    | '(' expr ')'                                  { $$ = $2; }
    | IDENT                                         { $$ = node0(N_IDENT, $1, @1.first_line); }
    | INT_LIT                                       { $$ = node0(N_INT, $1, @1.first_line); }
    | FLOAT_LIT                                     { $$ = node0(N_FLOAT, $1, @1.first_line); }
    | CHAR_LIT                                      { $$ = node0(N_CHAR, $1, @1.first_line); }
    | STRING_LIT                                    { $$ = node0(N_STRING, $1, @1.first_line); }
    | KW_TRUE                                       { $$ = node0(N_BOOL, "true", @1.first_line); }
    | KW_FALSE                                      { $$ = node0(N_BOOL, "false", @1.first_line); }
    ;

args
    : %empty                                        { $$ = node0(N_ARGS, NULL, @$.first_line); }
    | arg_list                                      { $$ = $1; }
    ;

arg_list
    : expr                                          { $$ = node1(N_ARGS, NULL, @1.first_line, $1); }
    | arg_list ',' expr                             { $$ = append($1, $3); }
    ;

%%

/* ================= Reading tokens from the lexical phase ================= */

static int next_token = 0;
static const Token *prev_token = NULL;
static const Token *current_token = NULL;

int parser_lex(void)
{
    while (next_token < g_tokens.count) {
        const Token *t = &g_tokens.items[next_token++];
        prev_token = current_token;
        current_token = t;
        yylval.str = t->lexeme;
        yylloc.first_line = yylloc.last_line = t->line;
        yylloc.first_column = t->col;
        yylloc.last_column = t->col + (int)strlen(t->lexeme);
        return t->code;
    }
    prev_token = current_token;
    current_token = NULL;
    if (prev_token) {
        yylloc.first_line = yylloc.last_line = prev_token->line;
    }
    return 0;
}

/* ================= Syntax error messages ================= */

static void clean_name(const char *name, char *out, size_t size)
{
    size_t n = strlen(name);
    if (n >= 2 && name[0] == '"' && name[n - 1] == '"') {
        snprintf(out, size, "'%.*s'", (int)(n - 2), name + 1);
    } else {
        snprintf(out, size, "%s", name);
    }
}

static int yyreport_syntax_error(const yypcontext_t *ctx)
{
    if (g_syntax_errors.count >= 25) return 0;

    yysymbol_kind_t expected[64];
    int n = yypcontext_expected_tokens(ctx, expected, 64);
    int expects_semicolon = 0;
    int expects_paren = 0;
    int expects_brace = 0;
    for (int i = 0; i < n; i++) {
        if (strcmp(yysymbol_name(expected[i]), "';'") == 0) expects_semicolon = 1;
        if (strcmp(yysymbol_name(expected[i]), "')'") == 0) expects_paren = 1;
        if (strcmp(yysymbol_name(expected[i]), "'}'") == 0) expects_brace = 1;
    }

    char expected_text[256] = "";
    for (int i = 0; i < n && i < 4; i++) {
        char name[64];
        clean_name(yysymbol_name(expected[i]), name, sizeof name);
        strncat(expected_text, i ? ", " : "", sizeof expected_text - strlen(expected_text) - 1);
        strncat(expected_text, name, sizeof expected_text - strlen(expected_text) - 1);
    }

    if (!current_token) {
        int line = prev_token ? prev_token->line : 1;
        if (expects_brace)
            errors_add(&g_syntax_errors, line, "Missing '}' at end of file");
        else if (n > 0 && n <= 4)
            errors_add(&g_syntax_errors, line, "Unexpected end of file, expected %s", expected_text);
        else
            errors_add(&g_syntax_errors, line, "Unexpected end of file");
        return 0;
    }

    if (expects_semicolon && prev_token) {
        errors_add(&g_syntax_errors, prev_token->line,
                   "Missing ';' after '%s'", prev_token->lexeme);
        return 0;
    }

    if (expects_paren) {
        errors_add(&g_syntax_errors, current_token->line,
                   "Missing ')' before '%s'", current_token->lexeme);
        return 0;
    }

    if (n > 0 && n <= 4)
        errors_add(&g_syntax_errors, current_token->line,
                   "Unexpected '%s', expected %s", current_token->lexeme, expected_text);
    else
        errors_add(&g_syntax_errors, current_token->line,
                   "Unexpected '%s'", current_token->lexeme);
    return 0;
}

void yyerror(const char *message)
{
    int line = current_token ? current_token->line : (prev_token ? prev_token->line : 1);
    errors_add(&g_syntax_errors, line, "%s", message);
}
