import AVFoundation
import SwiftUI
import UIKit

/// The app's one recorder. It belongs to the field that started a take, and lives
/// here rather than in a view so the words of a take still land in that field's
/// draft when the view goes away first.
@Observable @MainActor
final class DictationStore {
    enum Phase: Equatable {
        case idle
        case starting
        case recording
        case transcribing
        case failed(DictationFailure)
    }

    /// How long the mic ignores taps after a send: Send clears the field and the
    /// mic lands under the same thumb, so a double tap would otherwise start a take.
    private static let sendHoldOff: TimeInterval = 0.6

    /// A take this long isn't thrown away without asking.
    static let longTake: TimeInterval = 15

    private(set) var phase: Phase = .idle
    private(set) var owner: String?
    private(set) var startedAt: Date?
    /// The take's length once it stops counting.
    private(set) var length: TimeInterval = 0
    /// What the take has heard so far.
    private(set) var heard = ""

    @ObservationIgnored let meter = DictationMeter()
    /// A take's hint when its words are for `project`, whose names go ahead of the Mac's other projects'.
    static func hint(for project: String) -> String { "project:" + project }

    /// Makes a take's engine; the hint ("talk", or a project's) tells the Mac's VoiceToText what the words are likely to name.
    @ObservationIgnored var makeEngine: @MainActor (_ hint: String?) -> DictationEngine = { _ in SpeechDictationEngine() }
    /// Told before the microphone opens, and once the take is over: read-aloud can't share it.
    @ObservationIgnored var onMicrophone: ((_ open: Bool) -> Void)?

    /// Outlives a failed take only while its audio can be sent again.
    @ObservationIgnored private var engine: DictationEngine?
    @ObservationIgnored private var insert: ((String) -> Void)?
    @ObservationIgnored private var failed: ((DictationFailure) -> Void)?
    /// Bumped by every new or abandoned take, so a late answer from an older one is dropped.
    @ObservationIgnored private var take = 0
    @ObservationIgnored private var holdOffUntil = Date.distantPast
    /// The take goes on once the app is out of sight (Catch up's hands-free reply).
    @ObservationIgnored private var outOfSight = false

    init() {
        let center = NotificationCenter.default
        center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil,
                           queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { if self?.outOfSight == false { self?.stop() } }
        }
        center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            let began = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
                == AVAudioSession.InterruptionType.began.rawValue
            MainActor.assumeIsolated { if began { self?.stop() } }
        }
    }

    /// A take is under way in this field: it shows the recorder and a Stop.
    func isActive(_ owner: String) -> Bool {
        guard self.owner == owner else { return false }
        switch phase {
        case .starting, .recording, .transcribing: return true
        case .idle, .failed: return false
        }
    }

    /// How long the take has run, one whose words are still arriving too; none once it's over.
    var takeLength: TimeInterval {
        switch phase {
        case .recording: startedAt.map { Date().timeIntervalSince($0) } ?? 0
        case .transcribing: length
        case .idle, .starting, .failed: 0
        }
    }

    func failure(_ owner: String) -> DictationFailure? {
        guard self.owner == owner, case .failed(let failure) = phase else { return nil }
        return failure
    }

    /// This field's failed take can be sent again as it was spoken.
    func canResend(_ owner: String) -> Bool {
        failure(owner) != nil && engine != nil
    }

    /// What this field's take has heard so far, shown until Stop puts it in the draft.
    func words(_ owner: String) -> String {
        self.owner == owner ? heard : ""
    }

    /// Start a take for `owner`; `insert` receives its words, and `failed` why there are none.
    func start(owner: String, hint: String? = nil, outOfSight: Bool = false, insert: @escaping (String) -> Void,
               failed: ((DictationFailure) -> Void)? = nil) {
        guard Date() >= holdOffUntil else { return }
        switch phase {
        case .starting, .recording, .transcribing: return
        case .idle, .failed: break
        }
        take += 1
        let take = self.take
        self.owner = owner
        self.insert = insert
        self.failed = failed
        self.outOfSight = outOfSight
        startedAt = nil
        length = 0
        heard = ""
        phase = .starting
        onMicrophone?(true)
        let engine = makeEngine(hint)
        self.engine = engine
        Haptics.tap()
        Task {
            let failure = await engine.start(meter: meter, heard: { self.heard($0, take: take) },
                                             finished: { self.ended($0, take: take) })
            guard take == self.take else {
                engine.cancel()
                return
            }
            if let failure {
                fail(failure)
            } else {
                startedAt = Date()
                phase = .recording
            }
        }
    }

    /// Send the failed take again, as it was spoken.
    func resend() {
        guard case .failed = phase, let engine else { return }
        let take = self.take
        phase = .transcribing
        Haptics.tap()
        engine.resend(heard: { self.heard($0, take: take) }, finished: { self.ended($0, take: take) })
    }

    /// Stop listening and keep the words.
    func stop() {
        switch phase {
        case .recording:
            holdLength()
            phase = .transcribing
            Haptics.tap()
            engine?.stop()
        case .starting:
            let failed = failed
            cancel()
            failed?(.noSpeech)
        case .idle, .transcribing, .failed:
            break
        }
    }

    /// Drop the take or its notice.
    func cancel() {
        take += 1
        engine?.cancel()
        reset()
    }

    /// The field left the screen: finish what it started rather than listen out of sight.
    /// A take that can still be sent again waits for the field to come back.
    func leave(_ owner: String) {
        guard self.owner == owner else { return }
        if canResend(owner) { return }
        if failure(owner) != nil { cancel() } else { stop() }
    }

    /// A field that can't take the words after it leaves ends the take with it.
    func abandon(_ owner: String) {
        if self.owner == owner { cancel() }
    }

    func noteSent() {
        holdOffUntil = Date().addingTimeInterval(Self.sendHoldOff)
    }

    private func heard(_ words: String, take: Int) {
        if take == self.take { heard = words }
    }

    private func holdLength() {
        length = startedAt.map { Date().timeIntervalSince($0) } ?? 0
    }

    private func ended(_ result: Result<String, DictationFailure>, take: Int) {
        guard take == self.take else { return }
        switch result {
        case .success(let words):
            let insert = insert
            reset()
            insert?(words)
        case .failure(let failure):
            fail(failure)
        }
    }

    private func fail(_ failure: DictationFailure) {
        if engine?.canResend != true { engine = nil }
        if phase == .recording { holdLength() }
        heard = ""
        meter.level = 0
        phase = .failed(failure)
        onMicrophone?(false)
        Haptics.warning()
        failed?(failure)
    }

    private func reset() {
        engine = nil
        insert = nil
        failed = nil
        owner = nil
        startedAt = nil
        length = 0
        heard = ""
        meter.level = 0
        phase = .idle
        onMicrophone?(false)
    }
}
