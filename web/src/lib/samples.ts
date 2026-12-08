import type { Language } from "./types";

export interface Sample {
  id: string;
  label: string;
  group: "Programs" | "Errors";
  code: string;
  stdin?: string;
}

const c: Sample[] = [
  {
    id: "c-sum",
    label: "Sum and functions",
    group: "Programs",
    code: `#include <stdio.h>

int add(int a, int b) {
    return a + b;
}

int main() {
    int x = 3 * 4, y = 10;
    int total = 0;
    for (int i = 1; i <= 5; i++) {
        total += i;
    }
    int s = add(x, y) * 1 + 0;
    printf("Sum = %d\\n", s);
    printf("Total of 1..5 = %d\\n", total);
    return 0;
}
`,
  },
  {
    id: "c-factorial",
    label: "Factorial (reads input)",
    group: "Programs",
    stdin: "6\n",
    code: `#include <stdio.h>

int factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main() {
    int n;
    printf("Enter n: ");
    scanf("%d", &n);
    printf("\\n%d! = %d\\n", n, factorial(n));
    return 0;
}
`,
  },
  {
    id: "c-loops",
    label: "While, break, continue",
    group: "Programs",
    code: `#include <stdio.h>

int main() {
    int k = 0;
    int evens = 0;
    while (k < 20) {
        k++;
        if (k % 2 != 0) {
            continue;
        }
        if (k > 12) {
            break;
        }
        evens = evens + 1;
    }
    double avg = 7.5 / 2;
    printf("evens = %d, k = %d\\n", evens, k);
    printf("avg = %.2f\\n", avg);
    return 0;
}
`,
  },
  {
    id: "c-infinite",
    label: "Infinite loop (timeout)",
    group: "Programs",
    code: `#include <stdio.h>

int main() {
    int n = 0;
    while (1) {
        n = n + 1;
    }
    return 0;
}
`,
  },
  {
    id: "c-lexical",
    label: "Lexical error",
    group: "Errors",
    code: `#include <stdio.h>

int main() {
    int 2count = 5;
    int x = 10 @ 3;
    printf("x = %d\\n", x);
    return 0;
}
`,
  },
  {
    id: "c-syntax",
    label: "Syntax error",
    group: "Errors",
    code: `#include <stdio.h>

int main() {
    int x = 5
    int y = 10;
    if (x < y {
        printf("smaller\\n");
    }
    return 0;
}
`,
  },
  {
    id: "c-semantic",
    label: "Semantic error",
    group: "Errors",
    code: `#include <stdio.h>

int square(int n) {
    int r = n * n;
}

int main() {
    int x = 5;
    int x = 6;
    y = x + 1;
    int z = square(1, 2);
    break;
    return 0;
}
`,
  },
];

const cpp: Sample[] = [
  {
    id: "cpp-max",
    label: "Max of two (reads input)",
    group: "Programs",
    stdin: "12 7\n",
    code: `#include <iostream>
using namespace std;

int maxOf(int a, int b) {
    if (a > b) return a;
    else return b;
}

int main() {
    int a, b;
    cin >> a >> b;
    int m = maxOf(a, b);
    cout << "Max is " << m << endl;
    double half = m / 2.0;
    cout << "Half of it: " << half << endl;
    return 0;
}
`,
  },
  {
    id: "cpp-fib",
    label: "Fibonacci",
    group: "Programs",
    code: `#include <iostream>
using namespace std;

int fib(int n) {
    if (n < 2) {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}

int main() {
    for (int i = 0; i < 10; i++) {
        cout << fib(i) << " ";
    }
    cout << endl;
    int size = 4 * 8 + 0;
    cout << "size = " << size << endl;
    return 0;
}
`,
  },
  {
    id: "cpp-lexical",
    label: "Lexical error",
    group: "Errors",
    code: `#include <iostream>
using namespace std;

int main() {
    int total = 0;
    total = total # 2;
    cout << "unfinished << endl;
    return 0;
}
`,
  },
  {
    id: "cpp-syntax",
    label: "Syntax error",
    group: "Errors",
    code: `#include <iostream>
using namespace std;

int main() {
    int a = 4;
    while (a > 0 {
        a--;
    }
    cout << a << endl
    return 0;
}
`,
  },
  {
    id: "cpp-semantic",
    label: "Semantic error",
    group: "Errors",
    code: `#include <iostream>
using namespace std;

int twice(int v) {
    return v * 2;
}

int main() {
    int count = 3;
    cout << twice(count, 1) << endl;
    total = count + 1;
    continue;
    return 0;
}
`,
  },
];

const java: Sample[] = [
  {
    id: "java-squares",
    label: "Sum of squares",
    group: "Programs",
    code: `public class Main {
    static int square(int x) {
        return x * x;
    }

    public static void main(String[] args) {
        int total = 0;
        for (int i = 1; i <= 4; i++) {
            total += square(i);
        }
        System.out.println("Total: " + total);
        boolean big = total > 20;
        System.out.println("Big? " + big);
        double d = 2.5 * 2;
        System.out.println("d = " + d);
    }
}
`,
  },
  {
    id: "java-primes",
    label: "Primes below 30",
    group: "Programs",
    code: `public class Main {
    static boolean isPrime(int n) {
        if (n < 2) {
            return false;
        }
        for (int d = 2; d * d <= n; d++) {
            if (n % d == 0) {
                return false;
            }
        }
        return true;
    }

    public static void main(String[] args) {
        int count = 0;
        for (int i = 2; i < 30; i++) {
            if (isPrime(i)) {
                System.out.print(i + " ");
                count++;
            }
        }
        System.out.println();
        System.out.println("Found " + count + " primes");
    }
}
`,
  },
  {
    id: "java-lexical",
    label: "Lexical error",
    group: "Errors",
    code: `public class Main {
    public static void main(String[] args) {
        int price = 100;
        int tax = price @ 5;
        System.out.println("Price: " + price);
    }
}
`,
  },
  {
    id: "java-syntax",
    label: "Syntax error",
    group: "Errors",
    code: `public class Main {
    public static void main(String[] args) {
        int n = 3;
        if (n > 2 {
            System.out.println("big");
        }
        System.out.println("done")
    }
}
`,
  },
  {
    id: "java-semantic",
    label: "Semantic error",
    group: "Errors",
    code: `public class Main {
    static int half(int n) {
        return n / 2;
    }

    public static void main(String[] args) {
        int x = 3.5;
        boolean ok = 1;
        String s = 5;
        System.out.println(half(x) + y);
    }
}
`,
  },
];

export const SAMPLES: Record<Language, Sample[]> = { c, cpp, java };

export const DEFAULT_SAMPLE: Record<Language, string> = {
  c: "c-sum",
  cpp: "cpp-max",
  java: "java-squares",
};
