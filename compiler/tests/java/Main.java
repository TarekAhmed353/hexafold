import java.util.*;

public class Main {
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
        System.out.print("d = ");
        System.out.println(d);
        String name = "Hexafold";
        System.out.println("Hello " + name + " " + (1 + 2));
    }
}
