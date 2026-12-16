# Hexafold

Hexafold is a six-phase compiler for small subsets of C, C++ and Java. The compiler is written in C, with Flex generating the scanner and Bison generating an LALR(1) parser. It reads a source file and takes it all the way to x86-64 assembly. A Next.js web app sits on top: you write a program in the browser, press Compile & Run, and see what every phase produced along with the program's output.

Try it at https://hexafold.vercel.app.

Tarek Ahmed, Compiler Construction Lab, Department of CSE, Metropolitan University, Bangladesh.

## The six phases

| Phase | Source | What it produces |
|---|---|---|
| 1. Lexical analysis | `src/lexer/lexer.l` | Token stream with line numbers. Comments and whitespace are dropped and bad characters are reported. |
| 2. Syntax analysis | `src/parser/parser.y`, `src/ast/` | Abstract syntax tree. Precedence comes from `%left` and `%right`, and the dangling `else` is resolved in the grammar. |
| 3. Semantic analysis | `src/semantic/`, `src/symbol_table/` | Symbol table with nested scopes. Catches undeclared variables, redeclarations, scope violations and type mismatches. |
| 4. Intermediate code | `src/tac/` | Three-address code with temporaries (`t1`, `t2`) and labels (`L1`, `L2`). |
| 5. Optimization | `src/optimizer/` | Constant folding, algebraic simplification, copy propagation and dead code elimination. |
| 6. Code generation | `src/codegen/` | x86-64 assembly in NASM syntax, following the System V calling convention. |

`src/main.c` runs the phases in order. A phase only runs if the ones before it passed, so a syntax error stops the pipeline before semantic analysis.

## Project layout

```text
src/        the compiler (C, Flex, Bison)
web/        Next.js app and the /api/compile route
examples/   sample C, C++, Java and MiniC programs
tests/      valid and invalid test programs with expected output
docs/       grammar specification, project report and viva notes
Makefile
```

## Requirements

On Windows you need MinGW (for `gcc` and `mingw32-make`), [win_flex_bison](https://github.com/lexxmark/winflexbison) and Node.js 18.18 or newer. The Makefile looks for `flex` and `bison` first and falls back to `win_flex` and `win_bison`.

On Linux, install `gcc`, `flex`, `bison`, `make` and Node.js.

## Build and run the compiler

```powershell
mingw32-make                               # builds hexafold.exe (use make on Linux)
.\hexafold.exe --all examples\demo.c       # print every phase for one file
mingw32-make test                          # run the test suite
mingw32-make clean                         # remove build/ and the binary
```

Command line options:

- `--opt` adds the optimized three-address code to the output
- `--asm` adds the generated assembly
- `--all` turns on both
- `--lang c|cpp|java` sets the language name reported in the output
- `--json` prints everything as one JSON object, which is what the web app reads

## Run the web app

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:3000.

Pick C, C++ or Java, or load one of the example programs from the menu next to the language switch. Values for `scanf`, `cin` or `Scanner` go in the Input box before you compile; the program reads them in order, split on spaces and new lines. The sun and moon button switches between light and dark mode, and the choice is remembered.

When you press Compile & Run, the `/api/compile` route in `web/src/app/api/compile/route.ts` does the following:

1. Rebuilds `hexafold.exe` with `gcc` if any compiler source file changed since the last build, so an edit to `lexer.l` or `parser.y` shows up on the next compile without running make by hand.
2. Writes your code to a temporary file and runs `hexafold.exe --json` on it.
3. Runs the program by interpreting the syntax tree that Hexafold's parser built (`web/src/lib/compiler/interpreter.ts`), feeding it the text from the Input box.
4. Sends the phase output and the program output back to the page.

The program is never compiled with gcc, g++ or javac, and the generated assembly is shown but not assembled. Because the interpreter works from Hexafold's own syntax tree, a change to the grammar changes the program's output too.

## Deploying to Vercel

Set the Root Directory to `web`. Vercel can't run `hexafold.exe`, so on Vercel the route uses a TypeScript version of the same six phases in `web/src/lib/compiler/` instead. You can force that version locally by setting `FORCE_TS_COMPILER=1`.

## Documentation

- `docs/CFG_Specification.md` has the grammar.
- `docs/Project_Report.md` is the lab report.
- `docs/Viva_Guide.md` walks through each source file and what it does.
