#compdef lpm
_lpm() {
  local out line value about
  local -a offered
  out=$(command lpm __complete -- "${(@Q)words[2,CURRENT]}" 2>/dev/null)
  if [[ $? == 3 ]]; then
    _files
    return
  fi
  for line in "${(@f)out}"; do
    [[ -n $line ]] || continue
    value=${line%%$'\t'*}
    about=
    [[ $line == *$'\t'* ]] && about=${line#*$'\t'}
    offered+=("${value//:/\\:}${about:+:$about}")
  done
  if [[ $PREFIX == --*=* ]]; then
    compset -P '*='
  fi
  _describe 'lpm' offered
}
if ! (( $+functions[compdef] )); then
  autoload -Uz compinit && compinit
fi
compdef _lpm lpm
