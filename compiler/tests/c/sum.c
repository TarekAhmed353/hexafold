#include <stdio.h>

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
    printf("Sum = %d\n", s);
    printf("Total = %d\n", total);
    return 0;
}
