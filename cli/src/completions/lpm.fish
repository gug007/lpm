function __lpm_complete
    set -l words (commandline -opc)
    set -l word (commandline -ct)
    set -l out (command lpm __complete -- $words[2..-1] "$word" 2>/dev/null)
    if test $status -eq 3
        __fish_complete_path (string replace -r '^--[^=]*=' '' -- "$word")
        return
    end
    set -l kept (string match -r '^--[^=]*=' -- "$word")
    for line in $out
        echo "$kept$line"
    end
end
complete -c lpm -f -a '(__lpm_complete)'
