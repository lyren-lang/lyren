"""Lower small Coda functions to aarch64 and ask z3 whether the words compute the same
for every input.

    sel.py singles STEP MS             each operation with each literal, or every STEPth
    sel.py shapes|random|hard SEED COUNT MS

README.md says what it needs and what an answer means."""
import sys, random, subprocess, os, tempfile, time
from multiprocessing import Pool
from z3 import *
import z3.z3util as z3util
import a64
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../.work/release')) + '/'
ASM, LOW = ROOT+'coda+graph/coda_asm', os.environ.get('LOW', ROOT+'coda+targets/exports')
BIN = {'+':'+','-':'-','×':'*','÷u':'udiv','remu':'urem','÷s':'sdiv','rems':'srem','&':'&','|':'|','⊕':'^','≪':'shl','≫u':'shr','≫s':'sar'}
CMP = ['=','≠','<u','<s']
def W(t): return 32 if t=='i32' else 64

class Fn:
    """steps: (result type, op, operand type, operands). An operand is an int index of a value or ('n', n)."""
    def __init__(s, ins, steps, outs, branch=None): s.ins, s.steps, s.outs, s.branch = ins, steps, outs, branch
    def types(s): return list(s.ins) + [t for t,_,_,_ in s.steps]
    def text(s, name):
        ty = s.types()
        def o(x, t): return f'{x[1] - (2**W(t) if x[1] >> (W(t)-1) else 0)}:{t}' if isinstance(x, tuple) else f'%{x}'
        L = [f'  @{name}(' + ', '.join(f'%{i}: {t}' for i,t in enumerate(s.ins)) + ') → (' + ', '.join(ty[x] for x in s.outs) + ') {', '  ^0:']
        i = len(s.ins)
        for t, op, ot, a in s.steps:
            if len(a) == 1: L.append(f'    %{i} := {op} {o(a[0],ot)}')
            elif op == 'mul_high_u': L.append(f'    %{i} := {o(a[0],ot)} mul_high_u {o(a[1],ot)}')
            else: L.append(f'    %{i} := {o(a[0],ot)} {op} {o(a[1],ot)}')
            i += 1
        if s.branch is None: L.append('    ← ' + ', '.join(f'%{x}' for x in s.outs))
        else:
            # test a value: both arms give other operands to the join. ('neg', x) is an arm that computes 0 - x
            c, yes, no = s.branch; t = ty[s.outs[0]]
            if isinstance(no, tuple) and no[0] == 'neg' or isinstance(yes, tuple) and yes[0] == 'neg':
                L[0] = f'  @{name}(' + ', '.join(f'%{k}: {u}' for k,u in enumerate(s.ins)) + f') → ({t}) {{'
                arm = lambda x: '^1' if isinstance(x, tuple) and x[0]=='neg' else f'^2({o(x,t)})'
                x = no if isinstance(no, tuple) and no[0]=='neg' else yes
                L += [f'    ? %{c} {{ 0 ↦ {arm(no)}, _ ↦ {arm(yes)} }}', '  ^1:', f'    %{i} := 0:{t} - %{x[1]}', f'    → ^2(%{i})', f'  ^2(%{i+1}: {t}):', f'    ← %{i+1}']
                return '\n'.join(L + ['  }'])
            L[0] = f'  @{name}(' + ', '.join(f'%{k}: {u}' for k,u in enumerate(s.ins)) + f') → ({t}) {{'
            L += [f'    ? %{c} {{ 0 ↦ ^1({o(no,t)}), _ ↦ ^1({o(yes,t)}) }}', f'  ^1(%{i}: {t}):', f'    ← %{i}']
        return '\n'.join(L + ['  }'])
    def meaning(s, xs):
        vals, trap = list(xs), BoolVal(False)
        def g(x, w): return (-vals[x[1]] if x[0]=='neg' else BitVecVal(x[1], w)) if isinstance(x, tuple) else vals[x]
        for t, op, ot, a in s.steps:
            w = W(ot); x = g(a[0], w); y = g(a[1], w) if len(a) > 1 else None
            if op in ('÷u','remu','÷s','rems'): trap = Or(trap, y == 0)
            if op == '+': r = x + y
            elif op == '-': r = x - y
            elif op == '×': r = x * y
            elif op == '÷u': r = UDiv(x, y)
            elif op == 'remu': r = x - UDiv(x, y) * y  # rem_u_left in coda/rules
            elif op == '÷s': r = x / y
            elif op == 'rems': r = x - (x / y) * y  # rem_s_left
            elif op == '&': r = x & y
            elif op == '|': r = x | y
            elif op == '⊕': r = x ^ y
            elif op == '≪': r = x << (y & (w-1))
            elif op == '≫u': r = LShR(x, y & (w-1))
            elif op == '≫s': r = x >> (y & (w-1))
            elif op == 'mul_high_u': r = Extract(127,64,ZeroExt(64,x)*ZeroExt(64,y))
            elif op in CMP: r = If({'=':x==y,'≠':x!=y,'<u':ULT(x,y),'<s':x<y}[op], BitVecVal(1,32), BitVecVal(0,32))
            elif op == 'wrap': r = Extract(31,0,x)
            elif op == 'zext': r = ZeroExt(32,x)
            elif op == 'sext': r = SignExt(32,x)
            else: raise Exception(op)
            vals.append(r)
        if s.branch:
            c, yes, no = s.branch; w = vals[s.outs[0]].size()
            return trap, [If(vals[c] == 0, g(no,w), g(yes,w))]
        return trap, [vals[i] for i in s.outs]

def lower(fns, keep=None):
    src = 'coda 2 {\n' + ''.join(f'  export @f{i}\n' for i in range(len(fns))) + '\n'.join(f.text(f'f{i}') for i,f in enumerate(fns)) + '\n}\n'
    a = subprocess.run([ASM], input=src.encode(), capture_output=True)
    if a.returncode: raise Exception('asm: ' + a.stdout[:200].decode(errors='replace') + src[:600])
    o = subprocess.run([LOW], input=a.stdout, capture_output=True)
    if o.returncode: raise Exception('lower: ' + (o.stdout[:200]+o.stderr[:200]).decode(errors='replace'))
    with tempfile.NamedTemporaryFile(suffix='.o') as file:
        file.write(o.stdout); file.flush(); return a64.disassemble(file.name)

def entry(code, names, n):
    """The private body that the entry of this export calls, or the export itself."""
    at = names[f'_f{n}']
    while True:
        op, t = code[at]
        if op == 'bl': return int(t,16), False
        if op in ('ret','b') or op.startswith('cb'): return names[f'_f{n}'], True
        at += 4

def listing(code, at):
    L = []
    while at in code and len(L) < 30:
        L.append(f'{code[at][0]} {code[at][1]}'); at += 4
        if L[-1].startswith('ret'): break
    return '; '.join(L)

def check(job):
    f, body, code, words, limit, direct = job
    t0 = time.time(); xs = [BitVec(f'x{i}', W(t)) for i,t in enumerate(f.ins)]
    try:
        s = a64.State()
        IN, OUT = 1<<32, 2<<32
        if direct:
            s.x[0], s.x[1] = BitVecVal(IN,64), BitVecVal(OUT,64)
            for i,x in enumerate(xs): s.mem[IN+8*i] = x if x.size()==64 else Concat(BitVec(f'above{i}',32), x)
        else:
            for i,x in enumerate(xs): s.x[i] = a64.zx(x, 64)
        trap, e = a64.Machine(code, words, () if direct else (0,)).run(body, s)
    except (a64.Unknown, KeyError) as err: return ('unknown', repr(err), 0, f, body)
    want, vals = f.meaning(xs)
    bad = [want != trap]
    if e is not None: bad += [And(Not(want), a64.zx(v,64) != (e.mem[OUT+8*i] if direct else e.x[i])) for i,v in enumerate(vals)]
    F = simplify(Or(*bad)); way = 'bits'
    sol = SolverFor('QF_BV'); sol.set('timeout', limit // 4); sol.add(F); r = sol.check()
    if r == unknown:
        way = 'integers'; sol = SimpleSolver(); sol.set('smt.bv.solver', 2); sol.set('timeout', limit); sol.add(F); r = sol.check()
    if r == unknown:
        way = 'bits'; sol = SolverFor('QF_BV'); sol.set('timeout', limit); sol.add(F); r = sol.check()
    dt = time.time() - t0
    if r == unsat: return ('proved',way,dt,f,body)
    if r == sat:
        m = sol.model(); ok = simplify(substitute(F, *[(v, m.eval(v,model_completion=True)) for v in z3util.get_vars(F)]))
        if not is_true(ok): return ('open','the model of the solver does not hold',dt,f,body)
        return ('WRONG', str([(x, hex(m.eval(x,model_completion=True).as_long())) for x in xs]), dt, f, body)
    # a search without a proof: corner values and random ones
    cs = lambda w: [0,1,2,3,2**(w-1),2**(w-1)-1,2**w-1,2**w-2]+[random.getrandbits(random.randint(1,w)) for _ in range(40)]
    F = simplify(Or(*bad))
    for _ in range(150):
        sub = [(x, BitVecVal(random.choice(cs(x.size())), x.size())) for x in xs]
        if is_true(simplify(substitute(F, *sub))): return ('WRONG', str(sub), dt, f, body)
    return ('open','timeout',dt,f,body)

def run(fns, limit=10000, size=100, show=6):
    tally, slow = {}, 0
    jobs = []
    for i in range(0, len(fns), size):
        part = fns[i:i+size]; code, words, names = lower(part)
        for k,f in enumerate(part):
            try: b, direct = entry(code, names, k)
            except a64.Unknown as err: print('??', err); continue
            near = {a:c for a,c in code.items() if b <= a < b+1200}
            jobs.append((f, b, near, {a:w for a,w in words.items() if b <= a < b+1200}, limit, direct))
    shown = {}
    res = []
    with Pool(4) as pool:
        for job, (v, why, dt, f, b) in zip(jobs, pool.imap(check, jobs, chunksize=4)):
            tally[v] = tally.get(v,0)+1; slow = max(slow, dt); res.append((v,why,dt,f))
            if v != 'proved' and shown.get(v,0) < show:
                shown[v] = shown.get(v,0)+1
                print(v, why, '\n', f.text('f'), '\n  ', listing(job[2], b))
    tally['by integers'] = sum(x[1]=='integers' for x in res)
    print(tally, 'slowest %.1f s' % slow, flush=True); return res

def words(w):
    L = {0,1,2,3,4,5,6,7,9,10,12,15,16,24,31,32,63,64,65,127,128,232,255,256,257,4095,4096,4097,8192,0xfff000,0xffffff,0x1000000,0x1001000,
         0x7fffffff,0x80000000,0x80000001,0xffffffff,0xfffffffe,0xfffff000,0xfffff001,0xffffe000,0xff000000,0xff001000,0x55555555,0xaaaaaaaa,0x00ff00ff,0xff00ff00,0x7f7f7f7f,0xf000000f,0x0ff00000,0xffff0000,0xffff,0x10000,0x12345678,641,0xaaaaaaab,0xfffffff9,0xfffffffd}
    if w == 64:
        L |= {n << 32 for n in L} | {2**64 - n for n in L if n} | {2**63,2**63-1,2**63+1,2**62,0x100000001,0xf00000000000000f,0x5555555555555555,0x00ff00ff00ff00ff,0x80000000ffffffff,0xffffffff00000000,0x1fffffffe,2**33,2**40+2**32,0x123456789abcdef0}
    return sorted(n % 2**w for n in L)

def singles():
    F = []
    for t in ('i32','i64'):
        for op in list(BIN)+CMP+(['mul_high_u'] if t=='i64' else []):
            rt = 'i32' if op in CMP else t
            F.append(Fn([t,t],[(rt,op,t,[0,1])],[2]))
            for n in words(W(t)):
                F.append(Fn([t],[(rt,op,t,[0,('n',n)])],[1]))
                F.append(Fn([t],[(rt,op,t,[('n',n),0])],[1]))
    for op,a,b in (('wrap','i64','i32'),('zext','i32','i64'),('sext','i32','i64')): F.append(Fn([a],[(b,op,a,[0])],[1]))
    return F

def rand(r, hard):
    ins = [r.choice(('i32','i64')) for _ in range(r.randint(1,3))]; ty = list(ins); steps = []
    ops = ['+','-','+','-','&','|','⊕','≪','≫u','≫s','≪','≫u'] + CMP*2 + ['×','remu'] + (['÷u','÷s','rems'] if hard else [])
    L = {32: words(32), 64: words(64)}
    for _ in range(r.randint(2,6)):
        recent = lambda c: c[-1] if r.random() < .6 else r.choice(c)
        if r.random() < .22:
            k = r.choice(('wrap','zext','sext')); need = 'i64' if k=='wrap' else 'i32'
            c = [i for i,t in enumerate(ty) if t==need]
            if not c: continue
            steps.append(('i32' if k=='wrap' else 'i64', k, need, [recent(c)])); ty.append(steps[-1][0]); continue
        t = r.choice(ty); c = [i for i,u in enumerate(ty) if u==t]; op = r.choice(ops); w = W(t)
        a, b = recent(c), r.choice(c)
        if r.random() < .5:
            n = r.randrange(w) if op in ('≪','≫u','≫s') else 2**r.randrange(1,w) if op in ('×','remu','÷u','÷s','rems') and r.random()<.8 else r.choice(L[w])
            b = ('n', n)
        elif op in ('×','remu','÷u','÷s','rems') and not hard: b = ('n', 2**r.randrange(1,w))
        args = [a,b]
        if r.random() < .3 and op not in ('remu','÷u','÷s','rems'): args = [b,a]
        steps.append(('i32' if op in CMP else t, op, t, args)); ty.append(steps[-1][0])
    if not steps: return rand(r, hard)
    last = len(ty)-1; outs = [last]; br = None
    if r.random() < .3:
        c = [i for i,t in enumerate(ty) if t=='i32']
        t = ty[last]; same = [i for i,u in enumerate(ty) if u==t]
        if c:
            pick = lambda: r.choice(same) if r.random() < .7 else ('n', r.choice(L[W(t)]))
            br = (c[-1], pick(), pick())
    elif r.random() < .3 and last > len(ins): outs = [last, r.randrange(len(ins), last)]
    return Fn(ins, steps, outs, br)

def shapes(r):
    """The operands that the conditional rules look for, and programs one change away."""
    t = r.choice(('i32','i64')); w = W(t); N = lambda n: ('n', n % 2**w); k = r.randrange(1,w); kind = r.randrange(21)
    if kind in (15,16,17) and r.random() < .8: kind = r.randrange(15)
    near = lambda n: n if r.random() < .75 else max(0, min(w-1, n + r.choice((-1,1))))
    S, ins = [], [t,t,t]
    def e(op, a, b, rt=None): S.append((rt or ('i32' if op in CMP else t), op, t, [a,b])); return len(ins)+len(S)-1
    def one(op, a): S.append((('i32' if op=='wrap' else 'i64'), op, ('i64' if op=='wrap' else 'i32'), [a])); return len(ins)+len(S)-1
    def swap(op, a, b): return e(op, b, a) if r.random() < .5 else e(op, a, b)
    br = None; keep = []
    fac = lambda: r.choice((2**k, -2**k, 1+2**k, 1-2**k, 2**k-1, 2**k+2**r.randrange(1,w), -(2**k+2**r.randrange(1,w)), 3, 5, 7, 10, 2**(w-1), -1, 1, 0xfffffffd, 0xfffffffe))
    if kind == 0: a = e('≫u',0,N(k)); m = r.randrange(1,w); o = swap('&',a,N(2**m-1 if r.random()<.8 else 2**m+1)) if r.random()<.5 else e('remu',a,N(2**m))
    elif kind == 1: a = e('≪',0,N(k)); b = e('≫u',0 if r.random()<.9 else 1,N(near(w-k))); keep=[a]; o = swap('|',a,b)
    elif kind == 2:
        B = N(2**(w-1)); a = swap('+',0,B); b = swap('+',1,B) if r.random()<.5 else N(r.choice(words(w))); o = swap(r.choice(('<u','<u','=')),a,b); keep=[a]
        if r.random()<.4: br = (o,1,2)
    elif kind == 3:
        t, w = 'i64', 64; ins = ['i64']*4; S.clear(); lo = e('+',0,1); c = e('<u',lo,r.choice((0,1,2))); z = one('zext',c)
        o = swap('+',2,z); keep=[lo]
    elif kind == 4: a = e('-',0,1); c = e('<u',*r.choice(((1,0),(1,0),(0,1)))); c = one('zext',c) if t=='i64' else c; o = swap('×',a,c); keep=[a]
    elif kind in (5,6): a = swap('×',0,r.choice((1,N(fac())))); o = swap(r.choice('+-'),a,2); keep=[a]
    elif kind == 7:
        c = e('<s',*r.choice(((0,N(0)),(N(0),0),(0,N(1)),(N(2**w-1),0)))); o = 0; br = (c,0,('neg',0)) if r.random()<.5 else (c,('neg',0),0)
    elif kind in (8,9): a = e(r.choice(('≪','≫u','≫s')),0,N(k)); o = swap(r.choice(('+','-','&','|','⊕','<u','=')),a,r.choice((1,1,N(r.choice(words(w)))))); keep=[a]
    elif kind == 10:
        t, w = 'i64', 64; ins = ['i32','i64','i32']; S.clear(); z = one(r.choice(('zext','sext')),0); o = swap(r.choice(('+','-','×','<u','<s','&','÷u' if 0 else '|')),z,r.choice((1,('n',fac()%2**64))))
    elif kind == 11:
        t, w = 'i64', 64; ins = ['i64','i64']; S.clear(); a = e(r.choice(('≫u','≪','+','&')),0,('n',r.choice((32,31,33,1,2**32-1)))); b = one('wrap',a); o = one(r.choice(('zext','sext')),b); keep=[b]
    elif kind == 12: a = e('&',0,N(r.choice(words(w)))); o = e(r.choice(('=','≠','<u','<s')),a,N(0)); br = (o,1,2) if r.random()<.6 else None
    elif kind == 13: a = e(r.choice(('≪','≫u')),0,N(k)); b = e(r.choice(('≪','≫u')),1,N(r.randrange(1,w))); c = e(r.choice('|&⊕'),a,b); o = e(r.choice('|&⊕'),c,2); keep=[c]
    elif kind == 14: c = e(r.choice(CMP),0,r.choice((1,N(r.choice(words(w)))))); o = 1; br = (c,r.choice((0,1,2)),r.choice((0,1,2)))
    elif kind in (15,16,17):
        ALL = 2**w-1; rep = lambda b: int.from_bytes(bytes([b])*(w//8),'little'); x = 0
        if kind == 16: x = swap('&', e('⊕',0,N(ALL)), e('-',0,N(1))) if r.random()<.5 else e('-', e('&',0,e('-',N(0),0)), N(1))
        if kind == 17:
            for d in (1,2,4,8,16,32)[:5 if w==32 else 6]: x = e('|',x,e('≫u',x,N(d)))
            x = e('⊕',x,N(ALL))
        a = e('-',x,e('&',e('≫u',x,N(1)),N(rep(0x55)))); b = e('-',a,swap('×',e('&',e('≫u',a,N(2)),N(rep(0x33))),N(3)))
        c = e('&',e('+',b,e('≫u',b,N(4))),N(rep(0x0f) if r.random()<.9 else rep(0x0e))); o = e('≫u',e('×',c,N(rep(1))),N(w-8))
    elif kind == 18: b = r.choice('+-'); a = swap(b,0,N(r.choice(words(w)))); o = e(r.choice(CMP),a,N(r.choice(words(w))))
    elif kind == 20:
        # an i32 result that loses its high bits before an i64 reads it
        ins = ['i32','i64']; op = r.choice(('≪','×','+','≫u','≫s','-')); k = r.randrange(1,32)
        S.append(('i32',op,'i32',[0,('n',2**k if op=='×' else k)])); z = one(r.choice(('zext','zext','sext')),2)
        t, w = 'i64', 64; o = swap(r.choice(('+','-','&','|','⊕','<u','<s','×')),z,1 if r.random()<.7 else ('n',fac()%2**64))
    else: a = e('≫s',0,N(near(w-1))); b = e('⊕',0,a); o = e('-',b,a); keep=[a]
    if br and kind in (2,12): o = 1
    outs = [o] + ([keep[0]] if keep and br is None and r.random() < .2 else [])
    return Fn(ins, S, outs, br)

if __name__ == '__main__':
    t = time.time()
    if sys.argv[1] == 'singles': run(singles()[::int(sys.argv[2])], int(sys.argv[3]))
    else:
        r = random.Random(int(sys.argv[2])); run([shapes(r) if sys.argv[1]=='shapes' else rand(r, sys.argv[1]=='hard') for _ in range(int(sys.argv[3]))], int(sys.argv[4]))
    print('%.0f s' % (time.time()-t))
