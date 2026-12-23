import Foundation

/// One step of a take the Mac is transcribing.
struct DictationEvent {
    let id: String
    let kind: String
    let text: String
    let code: String
    let message: String

    init(_ o: [String: Any]) {
        id = o["id"] as? String ?? ""
        kind = o["event"] as? String ?? ""
        text = o["text"] as? String ?? ""
        code = o["code"] as? String ?? ""
        message = o["message"] as? String ?? ""
    }
}

/// The Mac's end of a take.
@MainActor
protocol DictationLink: AnyObject {
    func dictateStart(_ id: String, hint: String?)
    /// `sent` runs once the piece has left the phone: later, never inline.
    func dictateAudio(_ id: String, pcm: String, sent: @escaping @MainActor () -> Void)
    func dictateStop(_ id: String)
    func dictateCancel(_ id: String)
}

extension LpmClient: DictationLink {}

/// A take in the Mac's own VoiceToText: the phone streams what it hears and the
/// model picked there turns it into text, as it does for the desktop's mic.
///
/// A dropped link cancels the take on the Mac, so the phone keeps all of it until
/// the words are in: the mic stays open through the drop, and once the link is back
/// the Mac gets the take again from the start.
@MainActor
final class ComputerDictationEngine: DictationEngine {
    struct Waits {
        /// Past Stop the Mac is silent while it transcribes, and a long take on a slow
        /// model takes minutes. This only ends a wait for an answer that was lost.
        var answer: Duration = .seconds(300)
        /// How long a stopped take waits for the link before it's the user's to send again.
        var link: Duration = .seconds(30)
        /// A Mac that hasn't noticed the old link drop still has the take that was on
        /// it, and VoiceToText takes one at a time. It gives a silent phone 90 seconds.
        var busy: Duration = .seconds(100)
        var busyPause: Duration = .seconds(3)
    }

    /// Pieces on their way out at once. The rest wait here, so a slow link never has a
    /// long take queued ahead of the pings that prove it's alive.
    private static let window = 20
    /// Two seconds: with less than this at stake, talking again is the quicker way.
    private static let worthKeeping = 20
    private static let linkLostMessage = "Lost the connection to your Mac."

    private weak var link: DictationLink?
    private let microphone: DictationSource
    private let encoder = DictationPCMEncoder()
    private let hint: String?
    private let waits: Waits

    /// The take's name on the Mac, a new one each time it's sent.
    private var id = ""
    private var audio: [Data] = []
    private var sent = 0
    private var inFlight = 0
    private var linked = true
    /// The Mac has the take under `id` and is taking its audio.
    private var streaming = false
    private var stopping = false
    /// All the take's audio is in `audio`.
    private var ended = false
    /// Set once the take is sent again.
    private var busyUntil: ContinuousClock.Instant?

    private var words = ""
    /// How much of `audio` had gone out when `words` came back.
    private var heardThrough = 0
    private var heard: (@MainActor (String) -> Void)?
    private var finished: (@MainActor (Result<String, DictationFailure>) -> Void)?
    private var watchdog: Task<Void, Never>?
    private var pause: Task<Void, Never>?

    var canResend: Bool { finished == nil && !audio.isEmpty }
    private var resent: Bool { busyUntil != nil }

    init(link: DictationLink, hint: String? = nil, microphone: DictationSource? = nil,
         waits: Waits = Waits()) {
        self.link = link
        self.hint = hint
        self.microphone = microphone ?? DictationMicrophone()
        self.waits = waits
    }

    func start(meter: DictationMeter,
               heard: @escaping @MainActor (String) -> Void,
               finished: @escaping @MainActor (Result<String, DictationFailure>) -> Void) async -> DictationFailure? {
        guard await microphone.allowed() else { return .denied }
        if linked { begin() }
        let opened = microphone.open(meter: meter, deliver: { [weak self, encoder] buffer in
            for piece in encoder.encode(buffer) {
                DispatchQueue.main.async {
                    MainActor.assumeIsolated { self?.keep(piece) }
                }
            }
        }, lost: { [weak self] in self?.stop() })
        guard opened else {
            streaming = false
            link?.dictateCancel(id)
            return .unavailable
        }
        self.heard = heard
        self.finished = finished
        return nil
    }

    func stop() {
        guard finished != nil, !stopping else { return }
        stopping = true
        microphone.close()
        let tail = encoder.drain()
        // Queued behind the pieces already on their way here, so Stop can't pass them.
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.finished != nil else { return }
                if let tail { self.audio.append(tail) }
                self.ended = true
                self.pump()
            }
        }
        armWatchdog()
    }

    func cancel() {
        audio = []
        guard finished != nil else { return }
        close()
        link?.dictateCancel(id)
    }

    func resend(heard: @escaping @MainActor (String) -> Void,
                finished: @escaping @MainActor (Result<String, DictationFailure>) -> Void) {
        guard self.finished == nil else { return }
        self.heard = heard
        self.finished = finished
        stopping = true
        ended = true
        if audio.isEmpty {
            finish(.failure(.computer(Self.linkLostMessage)))
        } else if linked {
            startOver()
        } else {
            armWatchdog()
        }
    }

    func apply(_ event: DictationEvent) {
        guard event.id == id, finished != nil else { return }
        armWatchdog()
        switch event.kind {
        case "started" where resent:
            streaming = true
            pump()
        case "partial":
            // A live model hearing the take again starts from nothing: what it showed
            // before stays up until it has caught up.
            guard !resent || event.text.count >= words.count else { break }
            words = event.text
            heardThrough = max(heardThrough, sent)
            heard?(words)
        case "transcript":
            finish(.success(event.text))
        case "error":
            if event.code == "busy", let busyUntil, .now < busyUntil {
                startOverSoon()
            } else {
                finish(.failure(Self.failure(for: event)))
            }
        default:
            break
        }
    }

    /// The Mac cancels the take when the socket closes. The phone goes on listening.
    func linkLost() {
        linked = false
        streaming = false
        pause?.cancel()
        armWatchdog()
    }

    func linkReady(_ link: DictationLink) {
        self.link = link
        linked = true
        if finished != nil { startOver() }
    }

    /// The phone went to another Mac, which has no part in this take.
    func macLeft() {
        audio = []
        finish(.failure(.computer(Self.linkLostMessage)))
    }

    // MARK: sending

    /// A first take streams while the Mac's model loads. One sent again waits to hear it
    /// has started, since a busy Mac would throw the audio away.
    private func begin() {
        id = UUID().uuidString
        sent = 0
        inFlight = 0
        streaming = !resent
        link?.dictateStart(id, hint: hint)
        armWatchdog()
        pump()
    }

    private func startOver() {
        busyUntil = .now + waits.busy
        begin()
    }

    private func startOverSoon() {
        pause?.cancel()
        pause = Task { [weak self, waits] in
            try? await Task.sleep(for: waits.busyPause)
            guard !Task.isCancelled else { return }
            self?.begin()
        }
    }

    private func keep(_ piece: Data) {
        guard finished != nil, !ended else { return }
        audio.append(piece)
        pump()
    }

    private func pump() {
        guard streaming else { return }
        while sent < audio.count, inFlight < Self.window {
            let piece = audio[sent]
            sent += 1
            inFlight += 1
            link?.dictateAudio(id, pcm: piece.base64EncodedString()) { [weak self, id] in self?.pieceLeft(id) }
        }
        if ended, sent == audio.count {
            streaming = false
            link?.dictateStop(id)
        }
    }

    private func pieceLeft(_ take: String) {
        guard take == id, finished != nil else { return }
        inFlight -= 1
        armWatchdog()
        pump()
    }

    // MARK: ending

    private func finish(_ result: Result<String, DictationFailure>) {
        guard let finished else { return }
        close()
        guard case .failure(let failure) = result else {
            audio = []
            return finished(result)
        }
        // Words a live model already showed are better kept than lost to a failure,
        // unless there's much more to the take than they cover.
        let unheard = failure == .noSpeech ? 0 : audio.count - (words.isEmpty ? 0 : heardThrough)
        guard unheard < Self.worthKeeping else { return finished(result) }
        audio = []
        finished(words.isEmpty ? result : .success(words))
    }

    private func close() {
        finished = nil
        heard = nil
        streaming = false
        watchdog?.cancel()
        pause?.cancel()
        microphone.close()
    }

    /// Only a stopped take is waited on: while the mic is open, the take is the user's.
    private func armWatchdog() {
        guard stopping, finished != nil else { return }
        let wait = linked ? waits.answer : waits.link
        let reason = linked ? "Your Mac didn't send the words back." : Self.linkLostMessage
        watchdog?.cancel()
        watchdog = Task { [weak self] in
            try? await Task.sleep(for: wait)
            guard !Task.isCancelled else { return }
            self?.finish(.failure(.computer(reason)))
        }
    }

    private static func failure(for event: DictationEvent) -> DictationFailure {
        event.code == "too_short" || event.code == "no_speech" ? .noSpeech : .computer(event.message)
    }
}
