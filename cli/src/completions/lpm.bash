_lpm() {
  local typed="${COMP_LINE:0:COMP_POINT}" out code word line
  local -a words
  read -r -a words <<<"$typed"
  [[ "$typed" == *[[:space:]] ]] && words+=("")
  word="${words[${#words[@]}-1]}"
  out=$(command lpm __complete -- "${words[@]:1}" 2>/dev/null)
  code=$?
  COMPREPLY=()
  if [[ $code == 3 ]]; then
    # Before bash 4 there is no compopt: nothing here has bash list the files itself.
    type compopt >/dev/null 2>&1 || return
    compopt -o filenames
    [[ "$word" == --*=* ]] && word="${word#*=}"
    while IFS= read -r line; do COMPREPLY+=("$line"); done < <(compgen -f -- "$word")
    return
  fi
  # bash takes a word apart at : and =, and replaces only what follows the last one.
  local kept="${word%"${word##*[:=]}"}"
  [[ "$word" == --*=* ]] && kept="${kept#*=}"
  while IFS= read -r line; do
    line="${line%%$'\t'*}"
    [[ -n "$line" ]] && COMPREPLY+=("${line#"$kept"}")
  done <<<"$out"
}
if type compopt >/dev/null 2>&1; then
  complete -F _lpm lpm
else
  complete -o default -F _lpm lpm
fi
