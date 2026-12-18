import Foundation

extension SpeechStore {
    /// Read with `engine` ("device" or "mac") from now on. A message being read goes on
    /// in it from the sentence being heard; Catch up takes it from its next reading.
    func useEngine(_ engine: String) {
        guard engine != SpeechPrefs.engine else { return }
        SpeechPrefs.engine = engine
        guard isActive, run == nil, let id = sourceID else { return }
        read(id: id, title: title, subtitle: subtitle, segments: segments, marks: marks, from: segment ?? 0)
    }
}
