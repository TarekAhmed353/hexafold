# Viva edits: practice guide

Every edit below was tried on a copy of the compiler and builds with zero grammar conflicts. Line numbers are for the files as committed. They shift by a line or two once you start adding things, so search for the quoted text if a number looks off.

## How to rebuild after any edit

1. Stop the dev server with `Ctrl+C`.
2. Run `npm run dev` inside `web/`. The `predev` script runs `mingw32-make` in `compiler/` and copies the new `hexc.exe` into `web/bin/`.
3. Refresh the browser and press Run.

If you only want to check the compiler, run this inside `compiler/`:

```
mingw32-make
hexc.exe --lang c --json tests\c\sum.c
```

If Bison reports a conflict, the build stops. `parser.y` has `%expect 0`, so any shift/reduce or reduce/reduce conflict is an error. That's on purpose: you see the problem straight away instead of getting a parser that silently picks the wrong rule.

## How a token travels

`lexer.l` matches the text and calls a macro such as `KEYWORD(KW_INT)`. The macro records the token for the token table (type, line, column, lexeme) and returns the Bison token code. `parser.y` declares every token code with `%token`. So a new token always needs two edits: a `%token` line in `parser.y` and a rule in `lexer.l`. Bison generates `parser.tab.h`, which the lexer includes, and that is why the `%token` line has to exist before the lexer can use the name.

## 1. Add a new keyword (`repeat`)

In `parser.y`, in the keywords block (line 40), add a token:

```
%token KW_RETURN "return"  KW_BREAK "break"  KW_CONTINUE "continue"
%token KW_REPEAT "repeat"
```

In `lexer.l`, under "Keywords: control flow" (after line 73), add the rule:

```
"continue"                  { KEYWORD(KW_CONTINUE); }
"repeat"                    { KEYWORD(KW_REPEAT); }
```

Keyword rules must stay above the `{ID}` identifier rule. Flex picks the longest match, and when two rules match the same length it picks the one written first. If `"repeat"` came after `{ID}`, the word would come out as an IDENTIFIER.

Rebuild. Type `repeat` anywhere and phase 01 shows it as KEYWORD. The parser will reject it until you give it a grammar rule. To make `repeat (cond) stmt` behave like `while`, add one line to `while_stmt` in `parser.y` (after line 209):

```
    | KW_REPEAT '(' expr ')' stmt                   { $$ = node2(N_WHILE, NULL, @1.first_line, $3, $5); }
```

It builds a normal While node, so the semantic checks, TAC, optimizer and codegen work with no other changes.

## 2. Add a new operator (`**` for power)

In `parser.y`, declare the token after line 51:

```
%token OP_POW "**"
```

Give it a precedence level. Lines further down bind tighter, so put it right after the `*` line (line 61). Power is right-associative, which is why it uses `%right`:

```
%left  '*' '/' '%'
%right OP_POW
```

Add the grammar rule next to the other binary operators (after line 281):

```
    | expr OP_POW expr                              { $$ = node2(N_BINOP, "**", @2.first_line, $1, $3); }
```

In `lexer.l`, add the rule at the top of the operators section (line 107). It must come before `"*"`. Longest match would pick `**` anyway, but keeping two-character operators first makes the rule order easy to read.

```
"**"                        { OPERATOR(OP_POW); }
```

The rest of the compiler already understands `**`. The optimizer folds `2 ** 3 ** 2` to `512` (right-associative, so it's `2 ** 9`), and codegen emits a small multiply loop for non-constant powers. The real gcc will still reject `**` in the output console, because it isn't C. That's expected: the phases show your language, the console shows real C.

## 3. Add a new token type (`HEX_LITERAL`)

Token types are listed twice, once as an enum and once as display names. Both lists must stay in the same order.

In `src/tokens.h`, add the new type just before `TK_TYPE_COUNT`:

```
    TK_PREPROCESSOR,
    TK_HEX_LITERAL,
    TK_TYPE_COUNT
```

In `src/tokens.c`, add the name in the same position:

```
    "PREPROCESSOR",
    "HEX_LITERAL",
```

In `lexer.l`, add the rule in the literals section, above the `{DIGIT}+` rule (line 97):

```
"0"[xX][0-9a-fA-F]+                   { LITERAL(TK_HEX_LITERAL, INT_LIT); }
```

It returns `INT_LIT` to the parser, so `int mask = 0x1F;` parses with no grammar change. The token table shows `HEX_LITERAL 0x1F`, and the later phases already read hex constants.

## 4. Add a new grammar rule (`do ... while`)

In `parser.y`, add the keyword token (next to `KW_REPEAT` if you did edit 1):

```
%token KW_DO "do"
```

In `lexer.l`, add the keyword rule under "Keywords: control flow":

```
"do"                        { KEYWORD(KW_DO); }
```

In `parser.y`, add the rule to `while_stmt` (after line 209):

```
    | KW_DO stmt KW_WHILE '(' expr ')' ';'          { $$ = node2(N_WHILE, "do", @1.first_line, $5, $2); }
```

The node is a While node with the text `"do"`, and the children are in the same order as a normal while (condition first, body second). `tac.c` checks for that text and emits the body before the test, so the loop runs at least once. `break` and `continue` work inside it.

Test with:

```
int n = 0;
do {
    n++;
} while (n < 5);
```

## 5. Change an error message

Syntax messages are at the bottom of `parser.y`, in `yyreport_syntax_error`:

| Line | Message |
|---|---|
| 386 | `Missing ';' after '%s'` |
| 392 | `Missing ')' before '%s'` |
| 398 | `Unexpected '%s', expected %s` |
| 401 | `Unexpected '%s'` |

Lexical messages are at the end of `lexer.l` (lines 149–155), for example `Invalid character '%s'` on line 155. Semantic messages are in `src/semantic.c`; search for the text you see in the browser, such as `Undeclared variable`.

Change only the text inside the quotes. Keep each `%s`, because it is filled in with the token or name.

## 6. Precedence: where it is and how to change it

The precedence table is in `parser.y`, lines 53–64, starting at "Precedence: lowest first". Each line is one level. Operators on the same line have equal precedence. A line lower down binds tighter than every line above it. `%left` and `%right` set associativity for operators on that line, and `%nonassoc` forbids chaining.

To demonstrate a change, swap the `'+' '-'` line with the `'*' '/' '%'` line:

```
%left  '*' '/' '%'
%left  '+' '-'
```

Rebuild and run `int x = 1 + 2 * 3;`. Before the swap the tree is `+` at the top with `2 * 3` underneath, and the optimizer folds it to `7`. After the swap `*` is at the top with `1 + 2` underneath, and it folds to `9`. Put the lines back afterwards.

The last two lines, `LOWER_THAN_ELSE` and `KW_ELSE`, solve the dangling else. The `if` rule without `else` is tagged `%prec LOWER_THAN_ELSE`, which is lower than `KW_ELSE`, so Bison shifts the `else` and attaches it to the nearest `if`.
