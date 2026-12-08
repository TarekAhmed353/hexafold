#include <iostream>
using namespace std;

int max(int a, int b) {
    if (a > b) return a;
    else return b;
}

int main() {
    int a, b;
    cin >> a >> b;
    int m = max(a, b);
    cout << "Max is " << m << endl;
    double half = m / 2.0;
    cout << "Half: " << half << endl;
    bool ok = m > 10 && a != b;
    cout << ok << endl;
    return 0;
}
