import { SourceLanguage } from "./types";

export interface CodePreset {
  id: string;
  label: string;
  language: SourceLanguage;
  code: string;
  stdin?: string;
}

export const CODE_PRESETS: CodePreset[] = [
  {
    id: "c-valid",
    label: "C — Basic Arithmetic",
    language: "c",
    stdin: "",
    code: `#include <stdio.h>

int main() {
    int a = 10 + 5;
    int b = a * 2;
    int c = b / 3;
    int d = c - 4;

    printf("a = %d\\n", a);
    printf("b = %d\\n", b);
    printf("c = %d\\n", c);
    printf("d = %d\\n", d);
    return 0;
}`,
  },
  {
    id: "cpp-valid",
    label: "C++ — Basic Arithmetic",
    language: "cpp",
    stdin: "",
    code: `#include <iostream>
using namespace std;

int main() {
    int a = 10 + 5;
    int b = a * 2;
    int c = b / 3;
    int d = c - 4;

    cout << "a = " << a << endl;
    cout << "b = " << b << endl;
    cout << "c = " << c << endl;
    cout << "d = " << d << endl;
    return 0;
}`,
  },
  {
    id: "java-valid",
    label: "Java — Basic Arithmetic",
    language: "java",
    stdin: "",
    code: `public class Main {
    public static void main(String[] args) {
        int a = 10 + 5;
        int b = a * 2;
        int c = b / 3;
        int d = c - 4;

        System.out.println(a);
        System.out.println(b);
        System.out.println(c);
        System.out.println(d);
    }
}`,
  },
  {
    id: "c-stdin",
    label: "C — With Input (scanf)",
    language: "c",
    stdin: "7 13",
    code: `#include <stdio.h>

int main() {
    int a;
    int b;
    scanf("%d", &a);
    scanf("%d", &b);
    int total = a + b;
    printf("Total = %d\\n", total);
    return 0;
}`,
  },
  {
    id: "cpp-stdin",
    label: "C++ — With Input (cin)",
    language: "cpp",
    stdin: "6",
    code: `#include <iostream>
using namespace std;

int main() {
    int n;
    cin >> n;
    int sq = n * n;
    cout << "Square = " << sq << endl;
    return 0;
}`,
  },
  {
    id: "java-stdin",
    label: "Java — With Input (Scanner)",
    language: "java",
    stdin: "4 9",
    code: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int x = sc.nextInt();
        int y = sc.nextInt();
        System.out.println(x * y);
    }
}`,
  },
  {
    id: "error-semantic",
    label: "Error — Semantic",
    language: "c",
    stdin: "",
    code: `#include <stdio.h>

int main() {
    bool b = 5 + 3.2;
    int x = 10;

    if (x > 5) {
        int secret = 42;
        printf("%d", secret);
    }

    x = secret + missingVar;
    return 0;
}`,
  },
  {
    id: "error-syntax",
    label: "Error — Lex / Syntax",
    language: "cpp",
    stdin: "",
    code: `#include <iostream>
using namespace std;

int main() {
    int a = 10 @ 2;
    int b = 5 + ;
    int c = 20;
    return 0;
}`,
  },
];

export const LANGUAGE_META: Record<
  SourceLanguage,
  { name: string; fileName: string; defaultPresetId: string }
> = {
  c: { name: "C", fileName: "main.c", defaultPresetId: "c-valid" },
  cpp: { name: "C++", fileName: "main.cpp", defaultPresetId: "cpp-valid" },
  java: { name: "Java", fileName: "Main.java", defaultPresetId: "java-valid" },
  minicc: { name: "MiniC", fileName: "program.mc", defaultPresetId: "c-valid" },
};
