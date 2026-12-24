"""Puts copies of the iOS Demo*.swift files on virtual time, for macOS.

Date() reads demoNow() and main-queue timers go through demoAfter(), both defined in
Harness.swift. The notes image, which the app loads from its bundle (mobile/shared/demo),
is read from DEMO_PNG instead, and the popup page and the video of an answer from the
same folder.
"""
import glob
import os
import re
import sys

for path in glob.glob(os.path.join(sys.argv[1], 'Demo*.swift')):
    s = open(path).read()
    s = re.sub(r'DispatchQueue\.main\.asyncAfter\(deadline: \.now\(\) \+ (.*?)\) \{', r'demoAfter(\1) {', s)
    s = re.sub(r'Date\(timeIntervalSinceNow: (.*?)\)\)',
               r'Date(timeIntervalSince1970: demoNow().timeIntervalSince1970 + (\1)))', s)
    s = s.replace('Date()', 'demoNow()')
    if path.endswith('DemoNotes.swift'):
        s = s.replace('import UIKit\n', '')
        s = s[:s.index('/// The attached "screenshot"')] + (
            'func demoSummaryCardPNG() -> Data {\n'
            '    try! Data(contentsOf: URL(fileURLWithPath: ProcessInfo.processInfo.environment["DEMO_PNG"]!))\n'
            '}\n')
    if path.endswith('DemoActionPopup.swift'):
        s = s[:s.index('/// A sample page')] + (
            'private func demoPopupPage(_ name: String) -> String {\n'
            '    let png = URL(fileURLWithPath: ProcessInfo.processInfo.environment["DEMO_PNG"]!)\n'
            '    return try! String(contentsOf: png.deletingLastPathComponent()\n'
            '        .appendingPathComponent("\\(name).html"), encoding: .utf8)\n'
            '}\n')
    if path.endswith('DemoAnswerVideos.swift'):
        s = s[:s.index('/// A sample file, the same')] + (
            'private func demoSampleFile(_ name: String, _ ext: String) -> Data {\n'
            '    let png = URL(fileURLWithPath: ProcessInfo.processInfo.environment["DEMO_PNG"]!)\n'
            '    return try! Data(contentsOf: png.deletingLastPathComponent()\n'
            '        .appendingPathComponent("\\(name).\\(ext)"))\n'
            '}\n')
    open(path, 'w').write(s)
