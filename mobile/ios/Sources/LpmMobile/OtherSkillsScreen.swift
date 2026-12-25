import SwiftUI

/// The skills in one list's places that weren't made in lpm and aren't filed anywhere.
/// Tapping one reads it; Update all gets the newest version of each one whose source
/// has it.
struct OtherSkillsScreen: View {
    @Environment(AppModel.self) private var model

    let project: String
    let scope: LpmCommandScope

    @State private var error: String?

    private var store: LpmCommandsStore { model.lpmCommands }
    private var skills: [OtherSkill] { store.lists[project]?.list(scope)?.otherGroup ?? [] }
    private var updatable: [String] {
        skills.map(\.name).filter { store.updateAvailable(scope, $0) }
    }

    var body: some View {
        List {
            ForEach(skills) { skill in
                NavigationLink {
                    OtherSkillScreen(project: project, scope: scope, name: skill.name)
                } label: {
                    OtherSkillRow(skill: skill, updateAvailable: store.updateAvailable(scope, skill.name))
                }
            }
        }
        .overlay { if store.lists[project] == nil { SkillsUnread(project: project) } }
        .navigationTitle("Other skills")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { store.load(project) }
        .onAppear { store.open(project) }
        .onDisappear { store.close(project) }
        .toolbar {
            if !updatable.isEmpty {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Update all") { updateAll() }
                        .disabled(updatable.allSatisfy(store.updating.contains))
                }
            }
        }
        .alert("Couldn't change skills", isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } }),
               presenting: error) { _ in
            Button("OK", role: .cancel) {}
        } message: { Text($0) }
    }

    private func updateAll() {
        let names = updatable
        Task {
            do {
                try await store.update(project, names: names)
                Haptics.success()
            } catch {
                self.error = error.localizedDescription
                Haptics.error()
            }
        }
    }
}
