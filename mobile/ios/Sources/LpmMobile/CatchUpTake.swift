import AVFoundation
import Speech

/// Ends a hands-free take once the talking stops, as nobody is there to tap Stop. The
/// recognizer's words say it best; where they only come after the take, the level does.
@MainActor
final class CatchUpTake {
    static let quiet: TimeInterval = 2.5
    /// How long it waits for the first word.
    static let silent: TimeInterval = 8
    static let longest: TimeInterval = 90
    private static let voice: Float = 0.3

    private let started: Date
    private var last: Date?
    private var words = ""

    init(at now: Date = Date()) {
        started = now
    }

    /// Whether the take is over, given what's been heard and the level now.
    func isOver(words: String, level: Float, at now: Date = Date()) -> Bool {
        if words != self.words {
            self.words = words
            last = now
        } else if words.isEmpty, level > Self.voice {
            last = now
        }
        if now.timeIntervalSince(started) > Self.longest { return true }
        guard let last else { return now.timeIntervalSince(started) > Self.silent }
        return now.timeIntervalSince(last) > Self.quiet
    }

    /// Whether the microphone may open with the app out of sight: it was allowed before,
    /// there are headphones on so it's their wearer who pressed play, and lpm's own lock
    /// isn't in the way.
    static func mayListenAway(_ speech: SpeechStore) -> Bool {
        speech.hasHeadphones && !AppLock.shared.enabled
            && AVAudioApplication.shared.recordPermission == .granted
            && SFSpeechRecognizer.authorizationStatus() == .authorized
    }
}
