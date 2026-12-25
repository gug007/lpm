import SwiftUI

/// A reply by voice to the one being read: the button, the recorder, then its words to
/// fix or send.
struct CatchUpReply: View {
    @Bindable var store: CatchUpStore
    let dictation: DictationStore
    @FocusState private var focused: Bool

    private var owner: String { CatchUpStore.dictationOwner }

    var body: some View {
        switch store.phase {
        case .reading, .gap:
            if store.canReply {
                Button { store.reply() } label: {
                    Label("Reply by voice", systemImage: "mic.fill")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.roundedRectangle(radius: 14))
            }
        case .listening:
            card { recorder }
        case .reviewing, .sending:
            card { review }
        case .finished:
            EmptyView()
        }
    }

    private func card(@ViewBuilder _ content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8, content: content)
            .padding(.leading, 14)
            .padding(.trailing, 8)
            .padding(.vertical, 10)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    @ViewBuilder
    private var recorder: some View {
        let words = dictation.words(owner)
        let active = dictation.isActive(owner)
        if active || !words.isEmpty || store.hasDraft {
            DictationPreview(text: words.isEmpty && !store.hasDraft ? "Listening…" : store.draft.addingDictated(words),
                             maxHeight: 132)
                .fixedSize(horizontal: false, vertical: true)
                .foregroundStyle(words.isEmpty && !store.hasDraft ? .secondary : .primary)
        }
        HStack(spacing: 8) {
            DictationCancelButton(store: dictation, color: .secondary, label: active ? "Cancel dictation" : "Dismiss") {
                store.cancelTake()
            }
            DictationStrip(store: dictation, owner: owner, ink: .primary) { store.reply() }
                .frame(height: 22)
            if active { DictationStopButton(store: dictation, glyph: .white) }
        }
    }

    @ViewBuilder
    private var review: some View {
        let sending = store.phase == .sending
        TextField("Reply…", text: $store.draft, axis: .vertical)
            .lineLimit(1...6)
            .focused($focused)
            .disabled(sending)
        if let failure = store.failure {
            Text(failure)
                .font(.footnote)
                .foregroundStyle(.red)
                .fixedSize(horizontal: false, vertical: true)
        }
        HStack(spacing: 12) {
            Button("Cancel") { store.cancelReply() }
                .frame(minHeight: 44)
            Spacer(minLength: 0)
            DictationGhostMic(color: .secondary) { store.reply() }
            Button {
                focused = false
                store.send()
            } label: {
                ZStack {
                    Text("Send").font(.headline).opacity(sending ? 0 : 1)
                    if sending { ProgressView() }
                }
                .frame(minWidth: 64, minHeight: 28)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .disabled(!store.hasDraft)
        }
        .disabled(sending)
    }
}
