import Foundation

/// A turn's items, each edit marked `sharesName` when the turn edited another file of
/// the same name, so its line says which folder it's in. The desktop's
/// conversation/sharedNames.ts.
func markSharedNames(_ turn: [ConversationItem]) -> [ConversationItem] {
    func edited(_ item: ConversationItem) -> String? {
        item.tool.flatMap { $0.what == "edit" && !$0.path.isEmpty ? $0.path : nil }
    }
    func name(_ path: String) -> String { (path as NSString).lastPathComponent }
    let paths = Dictionary(grouping: Set(turn.compactMap(edited)), by: name)
    guard paths.values.contains(where: { $0.count > 1 }) else { return turn }
    return turn.map { item in
        guard let path = edited(item), paths[name(path)]?.count ?? 0 > 1 else { return item }
        return item.marked(\.sharesName)
    }
}
