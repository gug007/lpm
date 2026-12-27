import Foundation

/// The two versions of a conflicted file by the branches they come from: the one being
/// worked on, and the one coming in (the desktop's `conflictSides.ts`).
struct GitConflictSides: Equatable {
    struct Name: Equatable {
        let side: GitConflictSide
        /// The branch in full, and as short as a button takes it.
        let name: String
        let short: String
    }

    let keep: Name
    let take: Name

    private static let longest = 20

    /// A rebase puts the branch's own commits on top of the other's, so there Git calls
    /// the branch being worked on "theirs".
    init(source: String, branch: String, rebasing: Bool, into target: String) {
        let mine = [branch, target].first { !$0.isEmpty } ?? "this branch"
        let other = source.isEmpty ? "incoming" : source
        let (keepShort, takeShort) = Self.short(mine, other)
        let same = mine == other
        keep = Name(side: rebasing ? .theirs : .ours, name: same ? keepShort : mine,
                    short: keepShort.middleTruncated(Self.longest))
        take = Name(side: rebasing ? .ours : .theirs, name: same ? takeShort : other,
                    short: takeShort.middleTruncated(Self.longest))
    }

    init(_ merge: GitMergeState, into target: String) {
        self.init(source: merge.source, branch: merge.branch, rebasing: merge.rebasing, into: target)
    }

    func label(_ side: GitConflictSide) -> String {
        keep.side == side ? "kept \(keep.short)" : "took \(take.short)"
    }

    func name(_ side: GitConflictSide) -> String { keep.side == side ? keep.short : take.short }

    private static func short(_ mine: String, _ other: String) -> (String, String) {
        let (a, b) = (lastPart(mine), lastPart(other))
        if a != b { return (a, b) }
        // A pull merges a branch into its own copy here, both of one name.
        if other.hasSuffix("/\(mine)") { return (a, other.dropLast(mine.count) + a) }
        return mine == other ? ("local \(a)", "remote \(a)") : (mine, other)
    }

    private static func lastPart(_ branch: String) -> String {
        branch.split(separator: "/", omittingEmptySubsequences: false).last.map(String.init) ?? branch
    }
}

extension String {
    /// Its middle cut out, so both ends stay readable: a branch's prefix says what kind
    /// it is, and its ending tells it from its siblings.
    func middleTruncated(_ longest: Int) -> String {
        guard count > longest else { return self }
        let kept = longest - 1
        let head = Int(Double(kept) * 0.45)
        return "\(prefix(head))…\(suffix(kept - head))"
    }
}
