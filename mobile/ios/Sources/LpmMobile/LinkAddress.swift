import Foundation

/// An address as a text has it written out, without the marks that close the
/// sentence or a bracket around it. A bracket it opened itself is its own:
/// wikipedia.org/wiki/Mercury_(planet). The desktop's conversation/linkAddress.ts.
enum LinkAddress {
    private static let closingMarks = "?!.,:;*_~'\""
    private static let opening: [Character: Character] = [")": "(", "]": "[", "}": "{"]

    static func of(_ written: some StringProtocol) -> String {
        var address = String(written)
        while let last = address.last {
            let spare = opening[last].map { open in
                address.filter { $0 == last }.count > address.filter { $0 == open }.count
            } ?? false
            guard closingMarks.contains(last) || spare else { break }
            address.removeLast()
        }
        return address
    }
}
