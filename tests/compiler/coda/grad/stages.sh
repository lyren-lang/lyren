# stages.sh GRAD CODA MODULE SCRATCH REQUEST: send the text of a module through the stages
# and print what the evaluator answers, or what the stage says that refuses the module.
# The text of grad_settle is a module for the other tools, and the other texts are not.
out=$4/out
"$2"/coda_asm < "$3" > "$out.cw" && "$2"/coda_dis < "$out.cw" > "$out.in" || exit 1
for stage in flatten settle derive settle; do
  "$1"/grad_$stage < "$out.in" > "$out.coda" 2> "$out.said" || {
    cat "$out.said"
    exit
  }
  mv "$out.coda" "$out.in"
  [ $stage = settle ] || continue
  "$2"/coda_asm < "$out.in" > "$out.cw" && "$2"/verify < "$out.cw" || {
    echo "$stage: no module: $(head -n 1 "$out.cw")"
    exit
  }
done
{ echo "100000 $5"; cat "$out.cw"; } | "$2"/evaluate
