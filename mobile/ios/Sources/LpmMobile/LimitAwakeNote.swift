import SwiftUI

/// Under the limit bar's "Continues at 3:00 PM": it goes out only from the Mac, awake with
/// lpm open. Offers to keep it awake until then, or says that was done.
struct LimitAwakeNote: View {
    @Environment(AppModel.self) private var model
    let continues: LimitStop.Continues
    let now: Double

    private var store: KeepAwakeStore { model.keepAwake }
    private var macName: String { model.macName }
    private var at: Date { Date(timeIntervalSince1970: continues.at / 1000) }

    var body: some View {
        if let state = store.state {
            let now = Date(timeIntervalSince1970: now / 1000)
            switch LimitAwake.need(state, endsAt: store.endsAt, at: at, now: now) {
            case .hold:
                note(LimitAwake.needWords(macName), warns: true)
                if let error = store.error {
                    Text(error).font(.caption).foregroundStyle(.red)
                }
                LimitBarButton(title: "Keep awake until then", plain: true) {
                    Haptics.tap()
                    store.hold(continues.id, until: at)
                }
            case .say:
                note(LimitAwake.needWords(macName), warns: true)
            case .stopped:
                note(state.pausedNote(macName: macName) ?? "", warns: true)
            case nil:
                if store.held[continues.id] != nil, at > now, !state.paused {
                    note(LimitAwake.heldWords(macName), warns: false)
                }
            }
        }
    }

    private func note(_ words: String, warns: Bool) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Image(systemName: "moon").accessibilityHidden(true)
            Text(words).frame(maxWidth: .infinity, alignment: .leading)
        }
        .font(.caption)
        .foregroundStyle(warns ? AnyShapeStyle(usageWarnTint) : AnyShapeStyle(Color.primary.opacity(0.55)))
    }
}
