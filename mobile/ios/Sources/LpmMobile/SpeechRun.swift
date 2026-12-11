/// Readings played one after another (Catch up). While one is under way the audio
/// session and the Lock Screen stay with it between readings, and it takes the controls
/// of the Lock Screen and headphones.
@MainActor
protocol SpeechRun: AnyObject {
    /// The voice read to the end.
    func speechEnded()
    /// The Mac couldn't make the audio.
    func speechFailed()
    /// Another message, or a voice sample in Settings, is about to be read instead.
    func speechTaken()
    /// A call or unplugged headphones stopped the sound.
    func speechInterrupted()
    /// Whether it did something with `command`.
    func remote(_ command: SpeechRemote) -> Bool
}

enum SpeechRemote {
    case play, pause, toggle, stop, next, previous
}
