#include <stdio.h>

int fact(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * fact(n - 1);
}

int main() {
    int n;
    scanf("%d", &n);
    double avg = 7.5 / 2;
    printf("fact(%d) = %d\n", n, fact(n));
    printf("avg = %f\n", avg);
    int k = 0;
    while (k < 10) {
        k++;
        if (k == 3) continue;
        if (k > 6) break;
    }
    printf("k = %d\n", k);
    return 0;
}
