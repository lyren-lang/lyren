"""Symbolic execution of the AArch64 words that Coda emits, over z3 bit vectors.

The meaning of each instruction is written by hand after the Operation sections of
the Arm A64 instruction descriptions. Anything not listed raises Unknown."""
import re, subprocess
from z3 import *

class Unknown(Exception): pass

def disassemble(path):
    out = subprocess.run(['llvm-objdump','-d','--no-show-raw-insn',path],capture_output=True,text=True,check=True).stdout
    raw = subprocess.run(['llvm-objdump','-d',path],capture_output=True,text=True,check=True).stdout
    code, words, names = {}, {}, {}
    for line in out.splitlines():
        m = re.match(r'^([0-9a-f]+) <(.*)>:$', line)
        if m: names[m[2]] = int(m[1],16); continue
        m = re.match(r'^\s*([0-9a-f]+):\s+(\S+)\s*(.*)$', line)
        if m:
            code[int(m[1],16)] = (m[2], re.split(r'\s*[;<]', m[3])[0].strip())
    for line in raw.splitlines():
        m = re.match(r'^\s*([0-9a-f]+):\s+([0-9a-f]{8})\s', line)
        if m: words[int(m[1],16)] = int(m[2],16)
    return code, words, names

def split(text):
    parts, depth, cur = [], 0, ''
    for c in text:
        if c in '[{': depth += 1
        if c in ']}': depth -= 1
        if c == ',' and depth == 0: parts.append(cur.strip()); cur = ''
        else: cur += c
    if cur.strip(): parts.append(cur.strip())
    return parts

def num(t): return int(t.lstrip('#'), 0)
def bv(n, w): return BitVecVal(n, w)
def zx(x, w): return x if x.size() == w else ZeroExt(w - x.size(), x)

class State:
    def __init__(s): s.x = {}; s.flags = None; s.v = {}; s.mem = {}
    def copy(s):
        t = State(); t.x = dict(s.x); t.flags = s.flags; t.v = dict(s.v); t.mem = dict(s.mem); return t
    def get(s, r):
        if r in ('wzr','xzr'): return bv(0, 32 if r[0]=='w' else 64)
        n = int(r[1:])
        if n not in s.x: raise Unknown('reads unset ' + r)
        v = s.x[n]
        return v if r[0]=='x' else Extract(31,0,v)
    def set(s, r, v):
        if r in ('wzr','xzr'): return
        if r == 'sp' or r[0] not in 'wx': raise Unknown('writes ' + r)
        s.x[int(r[1:])] = zx(v, 64)

def shift(v, kind, n):
    w = v.size()
    if kind == 'lsl': return v << n
    if kind == 'lsr': return LShR(v, n)
    if kind == 'asr': return v >> n
    if kind == 'ror': return RotateRight(v, n)
    raise Unknown(kind)

def operand(s, parts, i, w):
    """A register or an immediate with an optional shift or extension behind it."""
    p = parts[i]
    if p.startswith('#'): v = bv(num(p), w)
    else: v = s.get(p)
    if i + 1 < len(parts):
        m = re.match(r'^(\w+)(?:\s+#(\S+))?$', parts[i+1])
        kind, n = m[1], int(m[2] or '0', 0)
        if kind in ('uxtw','sxtw','uxtb','uxth','sxtb','sxth'):
            k = {'b':8,'h':16,'w':32}[kind[-1]]
            low = Extract(k-1,0,v)
            v = (ZeroExt if kind[0]=='u' else SignExt)(w-k, low) if k < w else low
            v = v << n
        elif kind in ('lsl','lsr','asr','ror'): v = shift(v, kind, n)
        else: raise Unknown(kind)
    return v

def add_flags(a, b, c):
    w = a.size()
    u = ZeroExt(1,a) + ZeroExt(1,b) + ZeroExt(w, c)
    r = Extract(w-1,0,u)
    N = Extract(w-1,w-1,r) == 1
    C = Extract(w,w,u) == 1
    V = And(Extract(w-1,w-1,a) == Extract(w-1,w-1,b), Extract(w-1,w-1,a) != Extract(w-1,w-1,r))
    return r, (N, r == 0, C, V)

def holds(s, c):
    if s.flags is None: raise Unknown('flags unset')
    N,Z,C,V = s.flags
    return {'eq':Z,'ne':Not(Z),'hs':C,'lo':Not(C),'cs':C,'cc':Not(C),'mi':N,'pl':Not(N),'vs':V,'vc':Not(V),
      'hi':And(C,Not(Z)),'ls':Or(Not(C),Z),'ge':N==V,'lt':N!=V,'gt':And(Not(Z),N==V),'le':Or(Z,N!=V)}[c]

INVERT = dict(eq='ne',ne='eq',hs='lo',lo='hs',mi='pl',pl='mi',vs='vc',vc='vs',hi='ls',ls='hi',ge='lt',lt='ge',gt='le',le='gt')

def clz(v):
    w = v.size(); r = bv(w, w)
    for i in range(w): r = If(Extract(i,i,v)==1, bv(w-1-i,w), r)
    return r
def rbit(v): return Concat(*[Extract(i,i,v) for i in range(v.size())])
def ones(v):
    w = v.size(); return Sum([ZeroExt(w-1,Extract(i,i,v)) for i in range(w)])

class Machine:
    def __init__(m, code, words, traps):
        m.code, m.words, m.traps = code, words, traps
    def run(m, at, s, fuel=400):
        """Give (trap condition, state at the return) with both joined over all paths."""
        while True:
            fuel -= 1
            if fuel < 0: raise Unknown('fuel')
            if at in m.traps: return BoolVal(True), None
            op, text = m.code[at]; p = split(text)
            if op == 'ret': return BoolVal(False), s
            if op == 'b': at = int(p[0],16); continue
            branch = None
            if op.startswith('b.'): branch = holds(s, op[2:]), int(p[0],16)
            elif op in ('cbz','cbnz'):
                z = s.get(p[0]) == 0; branch = (z if op=='cbz' else Not(z)), int(p[1],16)
            elif op in ('tbz','tbnz'):
                k = num(p[1]); z = Extract(k,k,s.get(p[0])) == 0
                branch = (z if op=='tbz' else Not(z)), int(p[2],16)
            if branch:
                c, to = branch
                t1, s1 = m.run(to, s.copy(), fuel)
                t2, s2 = m.run(at+4, s, fuel)
                if s1 is None: return simplify(Or(c, t2)), s2
                if s2 is None: return simplify(Or(Not(c), t1)), s1
                j = State()
                for r in s1.x:
                    if r in s2.x:
                        a, b = s1.x[r], s2.x[r]
                        j.x[r] = a if a.eq(b) else If(c, a, b)
                for r in s1.mem:
                    if r in s2.mem:
                        a, b = s1.mem[r], s2.mem[r]
                        j.mem[r] = a if a.eq(b) else If(c, a, b)
                return simplify(If(c, t1, t2)), j
            m.step(op, p, s, at); at += 4
    def address(m, s, t):
        q = re.match(r'^\[(x\d+|sp)(?:, #(\S+))?\]$', t)
        if not q or q[1] == 'sp': raise Unknown('address ' + t)
        a = simplify(s.get(q[1]))
        if not is_bv_value(a): raise Unknown('address ' + t)
        return a.as_long() + int(q[2] or '0', 0)
    def step(m, op, p, s, at):
        if op in ('ldr','ldrb','ldrh','ldp','str','stp') and '[' in p[-1]:
            size = {'ldrb':8,'ldrh':16}.get(op) or (32 if p[0][0]=='w' else 64)
            a = m.address(s, p[-1])
            for k, r in enumerate(p[:-1]):
                slot, off = divmod(a + k*size//8, 8)
                if op[0] == 'l':
                    v = s.mem[slot*8]; s.set(r, zx(Extract(off*8+size-1, off*8, v), 32 if r[0]=='w' else 64))
                else:
                    if size != 64 or off: raise Unknown('narrow store')
                    s.mem[slot*8] = s.get(r)
            return
        d = p[0]; w = 32 if d[0] == 'w' else 64
        g = s.get
        if op == 'mov':
            v = bv(num(p[1]), w) if p[1].startswith('#') else g(p[1]); s.set(d, v)
        elif op == 'movn':
            k = int(p[2].split('#')[1]) if len(p) > 2 else 0
            s.set(d, bv(~(num(p[1]) << k), w))
        elif op == 'movk':
            k = int(p[2].split('#')[1]) if len(p) > 2 else 0
            mask = 0xffff << k
            s.set(d, (g(d) & bv(~mask & (2**w-1), w)) | bv(num(p[1]) << k, w))
        elif op in ('add','sub','adds','subs','cmp','cmn'):
            if op in ('cmp','cmn'): p = [('w' if p[0][0]=='w' else 'x')+'zr'] + p; op = 'subs' if op=='cmp' else 'adds'; d = p[0]
            a, b = g(p[1]), operand(s, p, 2, w)
            if op == 'add': s.set(d, a + b)
            elif op == 'sub': s.set(d, a - b)
            else:
                r, s.flags = add_flags(a, b if op=='adds' else ~b, bv(0 if op=='adds' else 1, 1)); s.set(d, r)
        elif op in ('neg','negs'):
            b = operand(s, p, 1, w)
            if op == 'neg': s.set(d, -b)
            else: r, s.flags = add_flags(bv(0,w), ~b, bv(1,1)); s.set(d, r)
        elif op in ('adc','adcs'):
            c = If(s.flags[2], bv(1,1), bv(0,1)); r, f = add_flags(g(p[1]), g(p[2]), c); s.set(d, r)
            if op == 'adcs': s.flags = f
        elif op in ('and','orr','eor','bic','orn','eon','ands'):
            a, b = g(p[1]), operand(s, p, 2, w)
            if op in ('bic','orn','eon'): b = ~b
            r = a & b if op in ('and','bic','ands') else a | b if op in ('orr','orn') else a ^ b
            s.set(d, r)
            if op == 'ands': s.flags = (Extract(w-1,w-1,r)==1, r==0, BoolVal(False), BoolVal(False))
        elif op == 'tst':
            r = g(d) & operand(s, p, 1, w); s.flags = (Extract(w-1,w-1,r)==1, r==0, BoolVal(False), BoolVal(False))
        elif op == 'mvn': s.set(d, ~operand(s, p, 1, w))
        elif op in ('lsl','lsr','asr','ror'):
            b = bv(num(p[2]), w) if p[2].startswith('#') else g(p[2]) & (w-1)
            a = g(p[1])
            s.set(d, a << b if op=='lsl' else LShR(a,b) if op=='lsr' else a >> b if op=='asr' else RotateRight(a,b))
        elif op in ('ubfx','sbfx'):
            k, n = num(p[2]), num(p[3]); f = Extract(k+n-1,k,g(p[1])); s.set(d, (ZeroExt if op[0]=='u' else SignExt)(w-n,f))
        elif op in ('ubfiz','sbfiz'):
            k, n = num(p[2]), num(p[3]); f = Extract(n-1,0,g(p[1])); s.set(d, (ZeroExt if op[0]=='u' else SignExt)(w-n,f) << k)
        elif op in ('bfi','bfxil'):
            k, n = num(p[2]), num(p[3]); mask = (1<<n)-1
            if op == 'bfi': s.set(d, (g(d) & bv(~(mask<<k)&(2**w-1),w)) | ((g(p[1]) & mask) << k))
            else: s.set(d, (g(d) & bv(~mask&(2**w-1),w)) | (LShR(g(p[1]),k) & mask))
        elif op == 'extr': s.set(d, Extract(w-1,0,LShR(Concat(g(p[1]),g(p[2])), num(p[3]))))
        elif op in ('sxtw','sxtb','sxth','uxtb','uxth','uxtw'):
            k = {'b':8,'h':16,'w':32}[op[-1]]; f = Extract(k-1,0,g(p[1])); s.set(d, (SignExt if op[0]=='s' else ZeroExt)(w-k,f))
        elif op == 'mul': s.set(d, g(p[1]) * g(p[2]))
        elif op == 'mneg': s.set(d, -(g(p[1]) * g(p[2])))
        elif op == 'madd': s.set(d, g(p[3]) + g(p[1]) * g(p[2]))
        elif op == 'msub': s.set(d, g(p[3]) - g(p[1]) * g(p[2]))
        elif op in ('umull','smull','umaddl','smaddl','umsubl','smsubl','umnegl','smnegl'):
            e = ZeroExt if op[0]=='u' else SignExt
            v = e(32,g(p[1])) * e(32,g(p[2]))
            if 'add' in op: v = g(p[3]) + v
            if 'sub' in op: v = g(p[3]) - v
            if 'neg' in op: v = -v
            s.set(d, v)
        elif op == 'umulh': s.set(d, Extract(127,64,ZeroExt(64,g(p[1]))*ZeroExt(64,g(p[2]))))
        elif op == 'udiv': a,b = g(p[1]),g(p[2]); s.set(d, If(b==0, bv(0,w), UDiv(a,b)))
        elif op == 'sdiv': a,b = g(p[1]),g(p[2]); s.set(d, If(b==0, bv(0,w), a/b))
        elif op == 'cset': s.set(d, If(holds(s,p[1]), bv(1,w), bv(0,w)))
        elif op == 'csetm': s.set(d, If(holds(s,p[1]), bv(-1,w), bv(0,w)))
        elif op == 'csel': s.set(d, If(holds(s,p[3]), g(p[1]), g(p[2])))
        elif op == 'csinc': s.set(d, If(holds(s,p[3]), g(p[1]), g(p[2])+1))
        elif op == 'csneg': s.set(d, If(holds(s,p[3]), g(p[1]), -g(p[2])))
        elif op == 'csinv': s.set(d, If(holds(s,p[3]), g(p[1]), ~g(p[2])))
        elif op == 'cinc': s.set(d, If(holds(s,p[2]), g(p[1])+1, g(p[1])))
        elif op == 'cneg': s.set(d, If(holds(s,p[2]), -g(p[1]), g(p[1])))
        elif op == 'cinv': s.set(d, If(holds(s,p[2]), ~g(p[1]), g(p[1])))
        elif op == 'ccmp' or op == 'ccmn':
            a = g(p[0]); w = a.size(); b = bv(num(p[1]),w) if p[1][0]=='#' else g(p[1]); c = holds(s,p[3]); n = num(p[2])
            _, f = add_flags(a, ~b if op=='ccmp' else b, bv(1 if op=='ccmp' else 0,1))
            s.flags = tuple(If(c, f[i], BoolVal(bool(n>>(3-i)&1))) for i in range(4))
        elif op == 'clz': s.set(d, clz(g(p[1])))
        elif op == 'rbit': s.set(d, rbit(g(p[1])))
        elif op == 'ldr' and re.match(r'^0x[0-9a-f]+$', p[1]):
            a = int(p[1],16); v = m.words[a]
            if w == 64: v |= m.words[a+4] << 32
            s.set(d, bv(v, w))
        elif op == 'fmov' and d[0] == 'd' and p[1][0] == 'x': s.v[d[1:]] = g(p[1])
        elif op == 'fmov' and d[0] == 's' and p[1][0] == 'w': s.v[d[1:]] = ZeroExt(32, g(p[1]))
        elif op == 'fmov' and d[0] == 'w': s.set(d, Extract(31,0,s.v[p[1][1:]]))
        elif op in ('cnt.8b','cnt') and d[0]=='v':
            x = s.v[re.match(r'v(\d+)',p[1])[1]]
            s.v[re.match(r'v(\d+)',d)[1]] = Concat(*[ones(Extract(8*i+7,8*i,x)) for i in reversed(range(8))])
        elif op in ('uaddlv.8b','addv.8b','uaddlv','addv'):
            x = s.v[re.match(r'v(\d+)',p[1])[1]]
            s.v[d[1:]] = Sum([ZeroExt(56,Extract(8*i+7,8*i,x)) for i in range(8)])
        else: raise Unknown(op + ' ' + ', '.join(p))
