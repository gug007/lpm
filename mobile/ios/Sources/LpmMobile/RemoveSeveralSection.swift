import SwiftUI

/// The copies about to be removed together, each with what it would lose and a tick
/// that leaves it out.
struct RemoveSeveralSection: View {
    let copies: [CopyRemoval.Going]
    @Binding var spared: Set<String>

    private var ticked: [CopyRemoval.Going] { copies.filter { !spared.contains($0.project.name) } }

    var body: some View {
        Section {
            ForEach(CopyRemoval.byRisk(copies).copies, id: \.project.name) { copy in
                RemoveCopyRow(copy: copy, ticked: !spared.contains(copy.project.name)) {
                    if spared.remove(copy.project.name) == nil { spared.insert(copy.project.name) }
                }
            }
            if copies.contains(where: CopyRemoval.isBeingChecked) { CheckingCopiesLine() }
        } header: {
            if let note = CopyRemoval.riskNote(ticked) { Text(note).textCase(nil) }
        } footer: {
            VStack(alignment: .leading, spacing: 6) {
                if let copy = ticked.first, ticked.count == 1 {
                    Text(CopyRemoval.deletes(copy.project))
                } else if !ticked.isEmpty {
                    Text(CopyRemoval.deletes(ticked.count))
                }
                if let cleanup = CopyRemoval.cleanupNote(ticked.map(\.cleanup)) { Text(cleanup) }
            }
        }
    }
}
