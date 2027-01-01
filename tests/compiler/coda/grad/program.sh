# program.sh LYR FILE: run a unit, and print the last line. Some refusals name the file as
# the command does, so it runs in the directory of the file.
cd "$(dirname "$2")" && "$1" run --dialect full "$(basename "$2")" 2>&1 | tail -n 1
