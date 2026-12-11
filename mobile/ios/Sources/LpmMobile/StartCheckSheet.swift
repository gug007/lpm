import SwiftUI

/// Puts the start that waits on something missing on screen, over whichever
/// screen Start was tapped on.
struct StartCheckSheets: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        @Bindable var store = model.startCheck
        return content
            .sheet(item: $store.held) { start in
                StartCheckSheet(start: start).environment(model)
            }
    }
}

/// What a project is missing before it can start, the desktop's bar above a
/// project: what was found, a button for each thing lpm can sort out, and Start
/// anyway. What gets sorted out leaves the list by itself.
struct StartCheckSheet: View {
    let start: HeldStart

    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.dismiss) private var dismiss

    private var store: StartCheckStore { model.startCheck }
    private var ready: Bool { start.items.isEmpty }
    private var working: Bool { start.items.contains(where: \.started) }

    private struct Watch: Equatable { let on: Bool, working: Bool }

    var body: some View {
        @Bindable var store = model.startCheck
        NavigationStack {
            List {
                Section {
                    ForEach(start.items) { item in
                        StartCheckRow(item: item, busy: store.fixing == item.id) { store.fix(item) }
                    }
                } header: {
                    Label(start.title, systemImage: ready ? "checkmark.circle" : "checklist")
                        .font(.headline)
                        .foregroundStyle(.primary)
                        .textCase(nil)
                        .padding(.bottom, 6)
                } footer: {
                    if let error = store.error { Text(error).foregroundStyle(.red) }
                }
                if !ready {
                    Button("Check again") { store.checkAgain() }.disabled(store.checking)
                }
            }
            .navigationTitle(start.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(ready ? "Start" : "Start anyway") { store.start() }
                }
            }
            .sheet(item: $store.opened) { FilePreviewSheet(target: $0).environment(model) }
        }
        .presentationDetents([.medium, .large])
        .presentationBackground(Color(.systemGroupedBackground))
        .task(id: Watch(on: scenePhase == .active && !ready, working: working)) {
            guard scenePhase == .active, !ready else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: working ? .seconds(2) : .seconds(5))
                if !Task.isCancelled { store.recheck() }
            }
        }
    }
}
