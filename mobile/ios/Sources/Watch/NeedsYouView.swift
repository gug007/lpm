import SwiftUI

/// The Watch app's one list: Talk, then every agent and automation waiting on an
/// answer, newest first, as the iPhone's notifications show them.
struct NeedsYouView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        NavigationStack {
            List {
                NavigationLink {
                    TalkView()
                } label: {
                    Label("Talk", systemImage: "mic.fill")
                }
                .listItemTint(.blue)
                Section {
                    if phone.items.isEmpty {
                        Text(phone.loading ? "Checking…" : phone.problem ?? "Nothing needs you.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    ForEach(phone.items) { item in
                        NavigationLink(value: item) {
                            ItemRow(item: item)
                        }
                    }
                } header: {
                    Text("Needs you")
                } footer: {
                    if let problem = phone.problem, !phone.items.isEmpty {
                        Text(problem)
                    }
                }
            }
            .navigationTitle("lpm")
            .navigationDestination(for: WatchItem.self) { AnswerView(item: $0) }
            .refreshable { await phone.refresh() }
        }
        .task(id: scenePhase) {
            if scenePhase == .active { await phone.refresh() }
        }
    }
}
