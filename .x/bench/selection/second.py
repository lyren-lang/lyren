"""Ask cvc5 about the single operations that z3 left open, and about every fourth one of
those that it decided over the integers."""
import sel, a64, sys, time
from z3 import *
import cvc5
from multiprocessing import Pool
def goal(f):
    c,w,n=sel.lower([f]); b,d=sel.entry(c,n,0); xs=[BitVec(f'x{i}',sel.W(t)) for i,t in enumerate(f.ins)]; s=a64.State()
    if d:
        s.x[0],s.x[1]=BitVecVal(1<<32,64),BitVecVal(2<<32,64)
        for i,x in enumerate(xs): s.mem[(1<<32)+8*i]=a64.zx(x,64)
    else:
        for i,x in enumerate(xs): s.x[i]=a64.zx(x,64)
    t,e=a64.Machine(c,w,() if d else (0,)).run(b,s); tr,v=f.meaning(xs)
    bad=[tr!=t]+([And(Not(tr),a64.zx(y,64)!=(e.mem[(2<<32)+8*i] if d else e.x[i])) for i,y in enumerate(v)] if e else [])
    return simplify(Or(*bad))
def ask(f):
    S=Solver(); S.add(goal(f)); text='(set-logic ALL)\n'+S.to_smt2().replace('bvudiv_i','bvudiv').replace('bvsdiv_i','bvsdiv')
    out=[]
    for mode in ('sum',):
        tm=cvc5.TermManager(); s=cvc5.Solver(tm); s.setOption('tlimit-per','10000')
        if mode!='bv': s.setOption('solve-bv-as-int',mode)
        p=cvc5.InputParser(s); p.setStringInput(cvc5.InputLanguage.SMT_LIB_2_6,text,'g'); sm=p.getSymbolManager(); r=''; t=time.time()
        while True:
            c=p.nextCommand()
            if c.isNull(): break
            r=str(c.invoke(s,sm)).strip() or r
        out.append((mode,r[:40],round(time.time()-t,1)))
        if r in('sat','unsat'): break
    return f.steps, out
if __name__=='__main__':
    res=sel.run(sel.singles(),2000,show=0)
    hard=[x[3] for x in res if x[0]=='open']; ints=[x[3] for x in res if x[1]=='integers']
    import collections
    with Pool(4) as p:
        for name,L in (('by integers',ints),('open',hard)):
            C=collections.Counter()
            for st,o in p.imap(ask,L[::4] if name=='by integers' else L): C[o[-1][:2]]+=1; (print(st,o) if name=='open' else 0)
            print(name,C,flush=True)
