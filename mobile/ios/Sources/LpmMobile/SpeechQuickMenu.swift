import SwiftUI

/// What a long press on a message's speaker, or on its Reading pill, offers: which
/// engine reads and how fast, as the desktop's Read aloud card does. Picking an
/// engine reads the message with it (`onRead`), or, while it's read (no `onRead`),
/// goes on in it from the sentence being heard.
struct SpeechQuickMenu: View {
    @Environment(AppModel.self) private var model
    var onRead: (() -> Void)?
    @AppStorage(SpeechPrefs.engineKey) private var engine = "device"

    var body: some View {
        Section("Read with") {
            option("This \(ThisDevice.noun)", "device")
            option("Mac", "mac")
        }
        Picker("Speed", selection: Binding(get: { model.speech.rate }, set: { model.speech.setRate($0) })) {
            ForEach(SpeechPrefs.rates, id: \.self) { Text(SpeechPrefs.rateLabel($0)).tag($0) }
        }
        .pickerStyle(.menu)
    }

    /// A toggle so the engine in use wears the menu's check, and picking it again still reads.
    private func option(_ name: String, _ id: String) -> some View {
        Toggle(name, isOn: Binding(get: { engine == id }, set: { _ in pick(id) }))
    }

    private func pick(_ id: String) {
        guard let onRead else {
            model.speech.useEngine(id)
            return
        }
        SpeechPrefs.engine = id
        onRead()
    }
}
