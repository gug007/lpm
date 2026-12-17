import SwiftUI

/// The Watch app's one list: every agent and automation waiting on an answer,
/// prompts and questions first, under one line for the agents at work. Talk is
/// the mic in the corner.
struct NeedsYouView: View {
    @Environment(PhoneLink.self) private var phone
    @Environment(\.scenePhase) private var scenePhase
    @State private var talking = false
    @State private var showingWork = false

    private var nothing: String {
        phone.noMac ? "Open lpm Link on your iPhone and connect to your computer, or try the demo." : "Nothing needs you."
    }

    var body: some View {
        NavigationStack {
            List {
                if let working = phone.working?.at(.now) {
                    Button {
                        showingWork = true
                    } label: {
                        WorkingRow(working: working)
                    }
                }
                if phone.items.isEmpty {
                    Text(phone.loading ? "Checking…" : phone.problem ?? nothing)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Section {
                    ForEach(phone.items) { item in
                        NavigationLink(value: item) {
                            ItemRow(item: item)
                        }
                    }
                } footer: {
                    if let problem = phone.problem, !phone.items.isEmpty {
                        if let updated = phone.updated {
                            Text("\(problem) Updated \(updated, format: .relative(presentation: .named, unitsStyle: .abbreviated)).")
                        } else {
                            Text(problem)
                        }
                    }
                }
            }
            .navigationTitle("Needs you")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        talking = true
                    } label: {
                        Image(systemName: "mic.fill")
                    }
                    .tint(.blue)
                    .accessibilityLabel("Talk")
                }
            }
            .navigationDestination(isPresented: $talking) { TalkView() }
            .navigationDestination(isPresented: $showingWork) { WorkingView() }
            .navigationDestination(for: WatchItem.self) { AnswerView(item: $0) }
            .refreshable { await phone.refresh() }
        }
        .task(id: scenePhase) {
            if scenePhase == .active { await phone.refresh() }
        }
    }
}
