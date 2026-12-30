"""The declarations the Demo*.swift files reach for outside themselves, lifted as they
are from the app's sources (argv[1]), so the replies carry the app's own numbers."""
import os
import sys


def between(name, start, end):
    s = open(os.path.join(sys.argv[1], name)).read()
    i = s.index(start)
    return s[i:s.index(end, i)]


print('import Foundation\n')
print(between('LpmProtocol.swift', 'private func statInt(', '/// Tokens aggregated under one key'))
print(between('StatsFormat.swift', 'struct Rate {', '/// Summed estimated cost across every per-model breakdown.'))
print(between('GitMergeTypes.swift', 'func pullRequestNumber(', '\n}\n') + '\n}\n')
print(between('KeyBarLayout.swift', 'enum KeyChord {', '\n}\n') + '\n}\n')
print(between('EnvSecret.swift', 'struct EnvSecret: Equatable {', '/// Where the computer a project runs on'))
print(between('EnvSecret.swift', 'fileprivate extension String {', '\n}\n') + '\n}')
