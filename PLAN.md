# Hexafold: Online Compiler Studio (CSE 415 Compiler Construction)

Hexafold is a web-based online compiler for C, C++ and Java. The name comes from the six (hexa) phases every program folds through. The editor sits on the left, the six compiler phases are on the right, and the real program output shows in a console at the bottom.

Our own compiler, written with Flex, Bison and C, produces the phases. Real gcc, g++ and javac produce the program output. It runs locally on Windows for the viva and online on Vercel for the live link.

On Vercel, the Flex/Bison compiler is built for Linux during Vercel's build step, so the live link shows the real phases too. Vercel has no gcc or Java at runtime, so on Vercel the program output comes from the JDoodle Compiler API. Locally it always uses my own gcc, g++ and javac.

Time limit: about 2 hours. Keep the language subset small. A working demo matters more than extra features.

## How to work on this project (Claude Code, read first)

Work on your own from step 1 to the last step. Do not stop to ask permission between steps.

- After each step, build it and test it yourself (run `mingw32-make`, run `hexc.exe` on the test files, run `npm run build`, call the API route with sample programs). Only move on when the step works.
- Once a step builds and passes its tests, and you are fully confident in it, commit it with a clear message and push if a remote exists. Then go straight to the next step.
- If something fails, fix it yourself. Try different approaches. Only stop if you are truly stuck after several real attempts.
- Do not put comments in the code.
- During the viva my teacher will ask me to edit `lexer.l` and `parser.y` live and rebuild. Keep those two files clean, readable and well organised so I can find things fast.

Only stop and notify me when you cannot continue without me. These are the only cases:

1. Creating the GitHub repository or logging in to GitHub, if `gh` is not installed or not logged in.
2. Getting the JDoodle credentials: I must sign up on JDoodle, open Compiler APIs on the free plan, and paste the client ID and client secret into `web/.env.local`. Ask for this only when you reach the JDoodle part. Until then, keep building with local compilers.
3. Importing the GitHub repo into Vercel and adding the environment variables there (step 10).
4. Anything that needs my password, an account, or payment.
5. A failure you could not fix after several real attempts.
6. A change that would break something in this plan (for example dropping a language or a phase).

When you notify me, say exactly what I need to do, in simple English, as numbered steps. When everything is finished, give me a short summary: what works, the live link, and anything I should test myself.

## My machine (already installed, do not install other versions)

| Tool | Version |
|---|---|
| OS | Windows 10 (cmd / PowerShell) |
| gcc / g++ | MinGW-W64 8.1.0 |
| make | `mingw32-make` 4.2.1 |
| Flex | `win_flex` 2.6.4 |
| Bison | `win_bison` 3.8.2 |
| Java | `javac` / `java` 24 |
| Node.js | 18 or newer |

No Docker anywhere in this project.

## Tech stack

| Part | Tech |
|---|---|
| Lexical analyzer | Flex (`compiler/src/lexer.l`) |
| Syntax analyzer | Bison (`compiler/src/parser.y`) with `%locations` so every node has the correct line number |
| Semantic, TAC, optimizer, codegen | C (C11), one `.c` and `.h` file per phase |
| Compiler build | `compiler/Makefile`. On Windows it uses `win_flex`, `win_bison` and builds `hexc.exe`. On Linux it uses `flex`, `bison` and builds `hexc`. |
| Web app | Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui |
| Code editor | `@monaco-editor/react` loaded from the local `monaco-editor` package, not the CDN (the viva room may have no internet) |
| Backend | One Next.js API route: `web/src/app/api/compile/route.ts` (no Express) |
| Fonts | System fonts only. Do not use `next/font/google`. |
| Running code online | JDoodle Compiler API (free plan, 20 runs per day) |
| Deployment | Vercel (Root Directory: `web`) |

## Folder structure

```
hexafold/
  PLAN.md
  README.md
  compiler/
    Makefile
    src/
      main.c
      common.h
      lexer.l
      parser.y
      ast.c / ast.h
      symtab.c / symtab.h
      semantic.c / semantic.h
      tac.c / tac.h
      optimizer.c / optimizer.h
      codegen.c / codegen.h
      json.c / json.h
    tests/
      c/  cpp/  java/
  web/
    package.json
    vercel.json
    next.config.ts
    .env.local          (not committed)
    .env.example
    bin/                (compiler binary copied here by the build script, not committed)
    scripts/build-compiler.js
    src/app/page.tsx
    src/app/api/compile/route.ts
    src/components/
    src/lib/samples.ts
    src/lib/types.ts
    src/lib/site.ts
  docs/
    VIVA_EDITS.md
```

## The compiler program: hexc

Usage:

```
hexc --lang c|cpp|java --json <file>
```

It always exits with code 0 when it finishes, even if the user's code has errors, and prints one JSON object to stdout. Errors in the user's code go inside the JSON, not as a crash.

### JSON output contract

```json
{
  "success": true,
  "language": "c",
  "phases": {
    "lexical":      { "status": "passed", "tokens": [{ "index": 1, "line": 1, "col": 1, "type": "KEYWORD", "lexeme": "int" }], "errors": [] },
    "syntax":       { "status": "passed", "tree": { "label": "Program", "line": 1, "children": [] }, "errors": [] },
    "semantic":     { "status": "passed", "symbols": [{ "name": "x", "type": "int", "kind": "variable", "scope": "main", "depth": 1, "line": 3 }], "errors": [] },
    "intermediate": { "status": "passed", "tac": ["t1 = b * c"], "quads": [{ "op": "*", "arg1": "b", "arg2": "c", "result": "t1" }] },
    "optimization": { "status": "passed", "before": [], "after": [], "changes": ["Constant folding: t1 = 3 * 4 -> t1 = 12"] },
    "codegen":      { "status": "passed", "asm": ["section .text"] }
  }
}
```

- `status` is one of `passed`, `failed`, `skipped`.
- If a phase fails, every later phase is `skipped`.
- Every error is `{ "line": 4, "message": "Undeclared variable 'y'" }`.
- Escape strings properly in JSON (quotes, backslashes, newlines).

### Supported language subset (keep it to this)

One lexer and one grammar handle all three languages. The grammar accepts the union of these constructs.

- Types: `int`, `float`, `double`, `char`, `bool` (C/C++), `boolean` (Java), `void`
- Declarations with or without an initial value, including `int a = 1, b = 2;`
- Arithmetic `+ - * / %`, relational `< <= > >= == !=`, logical `&& || !`, unary minus
- Assignment `=`, compound `+= -= *= /=`, `++` and `--`
- `if`, `if / else`, `while`, `for`, `return`, `break`, `continue`
- Functions with parameters and return values, function calls
- Output: `printf("...", args)` for C, `cout << a << "text" << endl;` for C++, `System.out.println(...)` and `System.out.print(...)` with `+` concatenation for Java
- Input: `scanf("%d", &x)` for C, `cin >> x;` for C++
- The lexer accepts these as single tokens: `#include <...>` lines, `using namespace std;`, `import ...;`
- Java wrapper: `public class Main { public static void main(String[] args) { ... } }` plus other `static` methods inside the class

Anything outside this subset gives a clear syntax error in the phases panel. The program still runs with the real compiler, so the output console still works.

### The six phases

1. Lexical analysis (`lexer.l`): token types KEYWORD, IDENTIFIER, INT_LITERAL, FLOAT_LITERAL, CHAR_LITERAL, STRING_LITERAL, OPERATOR, PUNCTUATOR, PREPROCESSOR. Track line and column. Skip whitespace and both comment styles. Report invalid characters and unterminated strings as lexical errors. Use `%option noyywrap nounistd never-interactive` so it builds on both Windows and Linux.
2. Syntax analysis (`parser.y`): LALR(1) grammar with `%left` / `%right` precedence, dangling else handled, `%locations` on, `error` recovery so several syntax errors can be reported. Build an AST and output it as the `tree`.
3. Semantic analysis (`semantic.c`, `symtab.c`): a scoped symbol table (global, function, block). Check undeclared variables, redeclaration in the same scope, type mismatch in assignment, wrong number of function arguments, missing return in a non-void function, and break/continue outside a loop.
4. Intermediate code (`tac.c`): three-address code with temporaries `t1, t2...` and labels `L1, L2...`. Also produce quadruples.
5. Optimization (`optimizer.c`): constant folding, algebraic simplification (`x * 1`, `x + 0`, `x * 0`), dead code after `return`/`goto`, and removal of unused temporaries. Do constant propagation only inside one basic block (stop at any label or jump) so loops stay correct. List every change in `changes`.
6. Code generation (`codegen.c`): x86-64 NASM-style assembly from the optimized TAC. Rules so the output is valid NASM:
   - Local variables and parameters live on the stack frame (`[rbp-8]`, `[rbp-16]`...), never as globals. This keeps recursion correct.
   - Parameters arrive in `rdi, rsi, rdx, rcx, r8, r9` and are copied to the stack in the function prologue.
   - String literals go in `section .rodata` with labels (`str0 db "Sum = %d", 10, 0`).
   - `printf` calls pass the format string label in `rdi` and values in `rsi, rdx...`, with `xor eax, eax` before `call printf`.
   - One epilogue per function, with no duplicate code after `ret`.

## The API route

`POST /api/compile` with body `{ language, code, stdin }`.

1. Write the code to a new temp folder (`os.tmpdir()`, which is `/tmp` on Vercel).
2. Phases: run the compiler binary from `web/bin/` (`hexc.exe` on Windows, `hexc` on Linux) with `--lang <lang> --json <file>` and parse the JSON. This works the same locally and on Vercel.
3. Real output, at the same time as step 2. Pick the runner like this:
   - Local runner (when `process.env.VERCEL` is not set): use my installed compilers.
     - C: `gcc main.c -o prog.exe`, then run `prog.exe`
     - C++: `g++ main.cpp -o prog.exe`, then run `prog.exe`
     - Java: read the public class name, save the file as `<ClassName>.java`, run `javac`, then `java -cp <tmp> <ClassName>`
     - Pass `stdin` to the running program.
     - Limits: 5 second run timeout, 10 second compile timeout, 64 KB output cap. Kill a timed-out process with `taskkill /pid <pid> /T /F` so child processes die too.
   - JDoodle runner (on Vercel): `POST https://api.jdoodle.com/v1/execute` with JSON `{ clientId, clientSecret, script, stdin, language, versionIndex }`. Take the language codes and version indexes for C, C++ and Java from JDoodle's language list (https://www.jdoodle.com/docs/api/languages) and put them in a constant: `c` index 7 and `cpp` index 7 (GCC 15.2.1), `java` index 6 (JDK 26.0.2). JDoodle returns stdout and stderr mixed in one `output` field, so sort compile errors, runtime errors and timeouts out of it as well as possible. The console label says "runner: JDoodle".
   - The free plan has 20 runs a day. When they run out (HTTP 429), show "Daily online run limit reached. Phases still work; run locally for unlimited output." in the console.
   - If the credentials are missing or JDoodle fails, still return the phases and show a clear message in the output console.
4. Code size cap: 64 KB.
5. Delete the temp folder at the end.
6. Return `{ phases, execution: { status, stdout, stderr, exitCode, timeMs, runner } }` where status is `ok`, `compile_error`, `runtime_error` or `timeout`, and runner is `local` or `jdoodle`. The console shows a small label saying which runner was used.
7. Set `export const maxDuration = 30` and `export const runtime = "nodejs"` in the route.

## The UI (must look clearly different from other students' projects)

Do not use the common dark navy theme with blue accents, rounded cards and a horizontal pipeline stepper. Hexafold uses this design:

- Theme: light by default with a warm paper background (`#f7f5ef`), dark ink text (`#1c1f1a`), and a tea-garden green accent (`#2f6b4f`). Amber (`#c98a1b`) is for warnings and red (`#b3261e`) for errors. There is also a dark mode toggle that uses a deep green-black background, not navy.
- Shape: small corner radius (6px), thin 1px borders, no glow and no heavy shadows. It should feel like a clean engineering notebook.
- Header: a full-width bar with the Hexafold wordmark (the name set in a monospace font, next to a small hexagon mark drawn in SVG with six segments that match the six phases), the language picker as a segmented control (C | C++ | Java), the sample program dropdown, the theme toggle, and a solid green Run button. `Ctrl+Enter` also runs.
- Left (about 55% width): the Monaco editor with a matching light and dark theme. Lines that have errors from any phase get red marks.
- Right (about 45% width): the phase rail. The six phases are stacked vertically as a numbered timeline (01 to 06) joined by a thin vertical line, like an accordion. Each row shows its number, name, a status pill (passed, failed, skipped) and a small metric (for example "42 tokens", "8 symbols", "3 changes"). Clicking a row expands it to show:
  - 01 Lexical: token table (index, line, type, lexeme) with token types colour-coded
  - 02 Syntax: collapsible parse tree
  - 03 Semantic: symbol table and semantic errors
  - 04 Intermediate: TAC list, with a toggle to show quadruples as a table
  - 05 Optimization: before and after side by side, with changed lines highlighted and the list of changes
  - 06 Code generation: assembly in a monospace block with a copy button
- When Run is pressed, the six timeline dots light up one after another (CSS animation only, no framer-motion). Then the first failed phase opens automatically, or 01 if everything passed.
- Bottom: a full-width console drawer that looks like a terminal (dark block even in light mode). It has two tabs, Input (stdin) and Output (stdout, stderr in red, exit code, run time). It can be collapsed.
- Footer: one small line, "Hexafold · Compiler Construction Project · <AUTHOR>". Put `AUTHOR` in `web/src/lib/site.ts` as an empty string I will fill in. Hide the author part while it is empty.
- Panels are resizable (shadcn Resizable). The layout stacks vertically on small screens.
- Sample programs for each language, including one with a deliberate error for each phase.

## npm scripts (in web/package.json)

- `web/scripts/build-compiler.js`: runs `mingw32-make` on Windows or `make` on Linux inside `../compiler`, then copies the binary into `web/bin/` (and `chmod 755` on Linux).
- `predev`: `node scripts/build-compiler.js`
- `dev`: `next dev`
- `build`: `node scripts/build-compiler.js && next build`
- `start`: `next start`

So `npm run dev` always rebuilds the compiler first. During the viva: edit `lexer.l` or `parser.y`, stop the server, run `npm run dev`, refresh the page.

## Deployment (Vercel)

- The Vercel build image is Amazon Linux 2023 and allows installing packages with `dnf` in the Install Command. `web/vercel.json` sets:
  - `installCommand`: `dnf install -y flex bison gcc make && npm install`
  - `buildCommand`: `npm run build` (this builds `hexc` for Linux and copies it to `web/bin/`)
- Vercel project settings: Root Directory `web`, and keep "Include files outside the root directory in the Build Step" turned on, because the compiler source is in `../compiler`.
- In `next.config.ts`, use `outputFileTracingIncludes` so `./bin/**` is bundled with the `/api/compile` route. Without this the binary will not exist at runtime.
- The Makefile must detect the platform: Windows uses `win_flex`, `win_bison` and outputs `hexc.exe`; Linux uses `flex`, `bison` and outputs `hexc`. On Linux link with `-static` if it builds, otherwise a normal dynamic build is fine.
- Environment variables (in `web/.env.local` locally and in Vercel project settings): `JDOODLE_CLIENT_ID`, `JDOODLE_CLIENT_SECRET`. Commit only `.env.example`.
- `.gitignore` must exclude `node_modules`, `.next`, `web/bin/`, `compiler/build/`, `*.exe`, `.env.local`.
- If the Vercel build fails on the `dnf` step or the binary is missing at runtime, fix it yourself first. Only notify me if it needs something in the Vercel dashboard.

## Build steps (do them in order without stopping, commit after each verified step)

| Step | What | Rough time |
|---|---|---|
| 1 | Git repo set up, `compiler/` skeleton: Makefile (Windows + Linux), `main.c`, `json.c`, basic `lexer.l` and a tiny `parser.y` that build `hexc.exe` and print the lexical phase JSON | 15 min |
| 2 | `web/` Next.js setup with the Hexafold theme, layout, offline Monaco, language picker, Run button, API route running hexc and the real compilers, phase 01 and the console working end to end | 20 min |
| 3 | Full grammar in `parser.y` with AST and `%locations`, phase 02 with tree view | 20 min |
| 4 | Symbol table and semantic checks, phase 03 | 15 min |
| 5 | TAC and quadruples, phase 04 | 10 min |
| 6 | Optimizer, phase 05 | 10 min |
| 7 | Codegen, phase 06 | 10 min |
| 8 | Sample programs, error line marks, timeline animation, dark mode, final tests in all 3 languages | 10 min |
| 9 | `docs/VIVA_EDITS.md` and `README.md` | 5 min |
| 10 | JDoodle runner (ask me for the credentials at this point), `vercel.json`, `next.config.ts` tracing, push to GitHub, then notify me to import the repo into Vercel and add the env variables | 15 min |

## docs/VIVA_EDITS.md (step 9)

A short practice guide that shows exactly which lines to change, and how to rebuild, for these likely viva requests:

- Add a new keyword (for example `repeat`)
- Add a new operator (for example `**` for power)
- Add a new token type in the lexer
- Add a new grammar rule (for example `do ... while`)
- Change an error message
- Show where precedence is defined and how to change it

## Done means

- `npm run dev` works with no internet connection
- C, C++ and Java samples show all six phases and the correct real output
- Programs that read input work with the Input tab
- Each kind of error (lexical, syntax, semantic) shows in the right phase with the right line number
- An infinite loop stops after 5 seconds with a timeout message
- I can add a keyword to `lexer.l`, rebuild, and see it in the token table in under a minute
- The Vercel link shows all six phases and runs a C, a C++ and a Java program through JDoodle
