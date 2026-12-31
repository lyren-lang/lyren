// The functions of C that c_programs.txt calls. Each adds up its inputs with weights, so
// one in the place of another changes the sum.
struct three { long a, b, c; };
struct pair { long a, b; };
struct mixed { unsigned char a; double b; float c; short d; };
struct reals { double a, b, c; };
struct inner { short a; float b; };
struct outer { struct inner a; struct three b; signed char c; };

long ly_three(struct three x) { return x.a + 10 * x.b + 100 * x.c; }

struct three ly_make(long n) { return (struct three){n, -n, n * n}; }

struct three ly_none(void) { return (struct three){7, 8, 9}; }

// Only one word of the record would find a register, and the last two inputs find it.
long ly_half(long a, long b, long c, long d, long e, struct pair x, int f, long g) {
  return a + 2 * b + 3 * c + 4 * d + 5 * e + 10 * x.a + 100 * x.b + 1000 * f + 10000 * g;
}

struct mixed ly_mixed(struct mixed x, signed char n, float y, struct reals z, double w) {
  return (struct mixed){x.a + n, x.b * y + w, x.c + z.a - z.b, x.d + (short)z.c};
}

// Nine numbers for eight registers, before a record and behind one.
double ly_reals(double a, struct reals x, double b, double c, double d, double e, double f,
                double g, double h, double i, struct reals y, long n) {
  return a + 2 * b + 3 * c + 4 * d + 5 * e + 6 * f + 7 * g + 8 * h + 9 * i +
         10 * (x.a + 2 * x.b + 4 * x.c) + 100 * (y.a + 2 * y.b + 4 * y.c) + 1000 * n;
}

struct outer ly_outer(struct outer x, long *count) {
  *count += x.b.b;
  return (struct outer){{x.a.a - 1, x.a.b * 2}, {x.b.c, x.b.a, x.b.b}, x.c - 1};
}
