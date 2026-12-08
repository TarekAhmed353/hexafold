# Hexafold

Hexafold is an online compiler for a small subset of C, C++ and Java, built for CSE 415 Compiler Construction. You write code in the editor on the left. Our own compiler, `hexc`, runs it through six phases and shows each one in the timeline on the right. The real program output comes from gcc, g++ and javac (or the JDoodle Compiler API on the hosted version) and appears in the console at the bottom.

The name comes from those six phases: lexical, syntax, semantic, intermediate code, optimization and code generation.

## Layout

```
compiler/        hexc, written with Flex, Bison and C11
  src/lexer.l      phase 1, tokens
  src/parser.y     phase 2, LALR(1) grammar and AST
  src/semantic.c   phase 3, with symtab.c for scoped symbols
  src/tac.c        phase 4, three-address code and quadruples
  src/optimizer.c  phase 5
  src/codegen.c    phase 6, x86-64 NASM
  tests/           sample programs for each language
web/             Next.js app (editor, phase rail, console, /api/compile)
docs/            VIVA_EDITS.md, a practice guide for live edits
```

## Running it locally (Windows)

You need MinGW-W64 gcc/g++ with `mingw32-make`, `win_flex`, `win_bison`, a JDK with `javac`, and Node.js 18 or newer, all on PATH.

```
cd web
npm install
npm run dev
```

Open http://localhost:3000. `npm run dev` first runs `scripts/build-compiler.js`, which builds `hexc.exe` with `mingw32-make` and copies it into `web/bin/`. The Monaco editor is served from `web/public/monaco`, copied out of the `monaco-editor` package at install time, so the app works with no internet connection.

After editing `lexer.l` or `parser.y`: stop the server, run `npm run dev` again, refresh the page.

## Using the compiler directly

```
cd compiler
mingw32-make
hexc.exe --lang c --json tests\c\sum.c
```

`--lang` takes `c`, `cpp` or `java`. `hexc` always exits with code 0 and prints one JSON object. Errors in the program go inside the JSON, each with a line number and a message. When a phase fails, every later phase is marked `skipped`.

On Linux the same Makefile uses `flex` and `bison` and produces `hexc`.

## What the compiler accepts

One lexer and one grammar cover all three languages:

- types `int`, `float`, `double`, `char`, `bool`, `boolean`, `void`, and `String` for Java
- declarations with or without initial values, including `int a = 1, b = 2;`
- arithmetic, relational and logical operators, unary minus, `=`, `+=`, `-=`, `*=`, `/=`, `++`, `--`
- `if`, `else`, `while`, `for`, `return`, `break`, `continue`
- functions with parameters, return values and calls, including recursion
- `printf` and `scanf` for C, `cout <<` and `cin >>` for C++, `System.out.println` and `System.out.print` with `+` concatenation for Java
- `#include` lines, `using namespace std;` and `import ...;` as single tokens
- `public class Main { public static void main(String[] args) { ... } }` with other `static` methods in the class

Anything outside this gives a syntax error in the phase rail. The real compiler still runs it, so the console output still works.

The semantic phase checks undeclared variables and functions, redeclaration in the same scope, type mismatches in assignments and arguments, wrong argument counts, missing returns in non-void functions, and `break` or `continue` outside a loop. It also catches constructs used in the wrong language, such as `cout` in a C program.

The optimizer does constant folding, constant propagation inside a basic block, algebraic simplification (`x * 1`, `x + 0`, `x * 0`), dead code removal after `return` and `goto`, copy propagation, and removal of unused temporaries. Each change is listed in phase 05.

Code generation targets x86-64 NASM with the System V calling convention. Locals and parameters live in the stack frame, so recursion works, and each function has a single epilogue.

## The API

`POST /api/compile` with `{ "language": "c", "code": "...", "stdin": "..." }`.

The route writes the code to a temp folder, then runs `hexc` and the real program at the same time. Locally it uses gcc, g++ or javac, with a 10 second compile limit, a 5 second run limit and a 64 KB output cap. A program that runs too long is killed with `taskkill /T /F` so child processes die too. On Vercel it sends the code to the JDoodle Compiler API instead (C and C++ on GCC 15.2.1, Java on JDK 26). The response is `{ phases, execution }`, and `execution.runner` is `local` or `jdoodle`. The console shows which one ran the program.

## Deploying to Vercel

`web/vercel.json` installs `flex`, `bison`, `gcc` and `make` with `dnf` and runs `npm run build`, which builds the Linux `hexc` before `next build`. `next.config.ts` traces `web/bin/**` into the `/api/compile` function so the binary exists at runtime.

In the Vercel project settings:

- Root Directory: `web`
- keep "Include files outside the root directory in the Build Step" turned on, because the compiler source lives in `../compiler`
- environment variables: `JDOODLE_CLIENT_ID` and `JDOODLE_CLIENT_SECRET`, from the Compiler APIs page of your JDoodle account

To keep a local copy of the credentials, copy `web/.env.example` to `web/.env.local` and fill in both values. Locally the app still uses your own compilers; JDoodle is only used when the `VERCEL` environment variable is set.

The JDoodle free plan gives 20 runs a day, reset at 23:55 UTC. Once they are used up, the console says "Daily online run limit reached. Phases still work; run locally for unlimited output." The phases come from `hexc`, so they keep working with no limit. If the credentials are missing or wrong, or JDoodle can't be reached, the console explains what went wrong.

JDoodle returns the program's output and its errors mixed in one field. The runner sorts them by looking for compiler error lines, Java exceptions, crash signals and JDoodle's timeout message, so the console can still say compile error, runtime error or timed out.

## Author

Set `AUTHOR` in `web/src/lib/site.ts` to show your name in the footer.
