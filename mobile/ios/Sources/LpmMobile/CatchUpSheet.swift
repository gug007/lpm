import SwiftUI

/// Catch up's player: the reply being read with the sentence the voice is on, the
/// controls, a reply by voice, and what comes next.
struct CatchUpSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    let store: CatchUpStore

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                if store.phase == .finished {
                    finished
                } else if let item = store.current {
                    CatchUpHeading(item: item)
                    CatchUpText(store: store)
                    if store.phase == .reading || store.phase == .gap {
                        SpeechTimeline(store: model.speech)
                    }
                    CatchUpControls(store: store, speech: model.speech)
                    CatchUpReply(store: store, dictation: model.dictation)
                    if store.phase == .reading || store.phase == .gap { CatchUpNext(store: store) }
                }
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { store.close() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Close")
                }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text("Catch up").font(.headline)
                        Text("\(store.index + 1) of \(store.items.count)")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .onChange(of: model.notificationOpens) { store.close() }
        .onDisappear { store.close() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { store.appOpened() }
        }
    }

    private var finished: some View {
        ContentUnavailableView {
            Label("You're all caught up", systemImage: "checkmark.circle")
        } description: {
            if store.leftSome { Text("Replies you skipped are still unread in Messages.") }
        } actions: {
            Button("Done") { store.close() }
                .buttonStyle(.borderedProminent)
        }
    }
}

/// Shows the sheet while Catch up runs. Dismissing it ends it.
struct CatchUpPresenter: ViewModifier {
    let store: CatchUpStore

    func body(content: Content) -> some View {
        content.sheet(isPresented: Binding(get: { store.open }, set: { if !$0 { store.close() } })) {
            CatchUpSheet(store: store)
                .interactiveDismissDisabled(store.phase == .listening || store.phase == .reviewing)
        }
    }
}
