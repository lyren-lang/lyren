# stages.sh GRAD CODA MODULE SCRATCH REQUEST: send the text of a module through the stages
# and print what the evaluator answers, or what the stage says that refuses the module.
out=$4/out
"$2"/coda_asm < "$3" > "$out.cw" && "$2"/coda_dis < "$out.cw" > "$out.in" || exit 1
for stage in flatten settle derive settle; do
  "$1"/grad_$stage < "$out.in" > "$out.coda" 2> "$out.said" || {
    cat "$out.said"
    exit
  }
  mv "$out.coda" "$out.in"
done
"$2"/coda_asm < "$out.in" > "$out.cw" && "$2"/verify < "$out.cw" || exit 1
{ echo "100000 $5"; cat "$out.cw"; } | "$2"/evaluate
