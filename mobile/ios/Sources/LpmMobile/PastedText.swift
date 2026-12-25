import Foundation

/// What a change to a field put in, when it's more than one letter at once: pasted,
/// where typing adds one at a time. Nil for typing and deleting.
func pastedText(from old: String, to new: String) -> String? {
    let start = zip(old, new).prefix { $0 == $1 }.count
    let end = zip(old.dropFirst(start).reversed(), new.dropFirst(start).reversed()).prefix { $0 == $1 }.count
    let inserted = new.dropFirst(start).dropLast(end)
    return inserted.count > 1 ? String(inserted) : nil
}
