"""Put one fault at a time into the lowerer, build it and count the functions that the
check calls wrong: singles, shapes, random, hard. Each source is put back after its build.
With numbers behind it, only these faults run."""
import subprocess, os, shutil, re, sys
R=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..')); A='coda/arch/aarch64/'
M=[
 ('width of a folded shift','same type of shift and reader not asked',A+'scales.lyr',"    | _ when code.type b from = code.type b at -> (\n      let other","    | _ when 0 < code.operation b at -> (\n      let other"),
 ('width of a folded shift','the same, and a second reader of the shift allowed',A+'scales.lyr',"    | _ when code.type b from = code.type b at -> (\n      let other","    | _ when 0 < code.operation b at -> (\n      let other","      | _ when 1 < count_of b v                 -> 0\n      | _ -> match shift b","      | _ when 2 < count_of b v                 -> 0\n      | _ -> match shift b"),
 ('constant extended the wrong way','low half alone makes a negative i64 immediate',A+'forms.lyr',"      | 0 when type = 0          -> negative_distance low","      | 0                        -> negative_distance low"),
 ('constant extended the wrong way','product factor negated without the borrow',A+'forms.lyr',"          | _ when lo = 0 -> 0 - hi\n          | _             -> 4294967295 - hi;","          | _             -> 0 - hi;"),
 ('input extended the wrong way','sext as zext',A+'operations.lyr',"encoder.with_sign b d x to","encoder.extract b 1 d x 0 32 to"),
 ('comparison at the wrong width','sign bit of an i64 taken at 31',A+'operations.lyr',"encoder.shr_u_number b width d x (31 + 32 * width) to","encoder.shr_u_number b width d x 31 to"),
 ('comparison at the wrong width','cmp with a number always on 32 bits',A+'operations.lyr',"encoder.compare_number   b type x n to","encoder.compare_number   b 0 x n to"),
 ('guard that is defined but false','any second run accepted in a mask',A+'patterns.lyr',"        | 1 -> 4096 + 64 * ((64 - at) % 64) + ones","        | 2 -> 4096 + 64 * ((64 - at) % 64) + ones\n        | 1 -> 4096 + 64 * ((64 - at) % 64) + ones"),
 ('guard that is defined but false','rotation counts need not sum to the width','coda/machine/rotations.lyr',"            | n when n = width -> k","            | n when 0 < n -> k"),
 ('missing trap','a divisor that is no literal is not tested','coda/machine/compute.lyr',"      | _                               -> check_divisor b at y to","      | _                               -> to"),
 ('edge of a range','signed power accepts the signed minimum',A+'forms.lyr',"match n - 1 < 30 + 32 * code.type b at with","match n - 1 < 31 + 32 * code.type b at with"),
 ('edge of a range','zero as a negative comparison (cmn)',A+'forms.lyr',"      | 0               -> far\n","      | 0               -> below 0\n"),
 ('rounding','short factor for every divisor',A+'quotients.lyr',"    match c - left < power + 1 with\n      | true  -> brief","    match c - left < power * 2 + 1 with\n      | true  -> brief"),
 ('signed for unsigned','clipped difference with the operands of the test exchanged',A+'scales.lyr',"y + 65536 * x with","x + 65536 * y with"),
]
def sh(c,**k): return subprocess.run(c,shell=True,capture_output=True,text=True,**k)
L=open(R+'/.work/boot-path').read().strip()
os.makedirs(R+'/.work/mut',exist_ok=True)
for i,(kind,what,f,*edits) in enumerate(M):
    if sys.argv[1:] and str(i) not in sys.argv[1:]: continue
    p=f'{R}/{f}'; old=open(p).read()
    new=old
    for a,b in zip(edits[::2],edits[1::2]):
        if old.count(a)!=1: sys.exit(f'{what}: the source has changed')
        new=new.replace(a,b)
    try:
        open(p,'w').write(new); r=sh(f'{L} build //coda/targets:exports --profile release',cwd=R)
        out=f'{R}/.work/mut/m{i}'
        if r.returncode: print(i,'BUILD',(r.stdout+r.stderr)[:400]); continue
        shutil.copy(R+'/.work/release/coda+targets/exports',out)
    finally: open(p,'w').write(old)
    e=dict(os.environ,LOW=out); res=[]
    for args in ('singles 1 500','shapes 1 1500 500','random 2 1500 500','hard 3 300 500'):
        t=sh(f'timeout 100 python3 sel.py {args}',cwd=os.path.dirname(os.path.abspath(__file__)),env=e).stdout
        m=re.search(r"'WRONG': (\d+)",t); res.append(m[1] if m else '0' if 'proved' in t else 'ERR'); open(f'{R}/.work/mut/m{i}.{args.split()[0]}.txt','w').write(t)
    print(i,kind,'|',what,'|',' '.join(res),flush=True)
print(sh(f'{L} build //coda/targets:exports --profile release; git status --short',cwd=R).stdout[-300:])
