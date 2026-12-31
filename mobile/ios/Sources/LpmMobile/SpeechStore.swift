import AVFoundation
import SwiftUI

/// Reads an automation result aloud with the phone's own voice. Lives on AppModel
/// rather than in a view, so playback survives leaving the chat — the point of the
/// feature is listening to a digest with the screen off.
///
/// Text is spoken one segment at a time rather than as a single utterance: that is
/// what makes pause responsive, gives progress to report, and lets skip jump by
/// sentence. AVSpeechSynthesizer has no timeline, so there is no seeking by time —
/// skip moves between segments and the progress bar counts characters spoken.
@Observable @MainActor
final class SpeechStore {
    enum Mode { case idle, speaking, paused }

    private(set) var mode: Mode = .idle
    private(set) var title = ""
    private(set) var subtitle = ""
    /// Which message is being read, so its own button can become a stop button.
    private(set) var sourceID: String?
    private(set) var elapsed: TimeInterval = 0
    private(set) var progress: Double = 0
    /// The markdown block being spoken, for the reader's highlight.
    private(set) var speakingBlock: Int?
    /// The sentence being spoken and the word in it, for a reply's marks.
    private(set) var mark: SpokenMark?
    /// The segment being spoken and how many there are, for where the player says it is.
    private(set) var segment: Int?
    private(set) var segmentCount = 0
    /// Whether the conversation keeps what's being read in view.
    @ObservationIgnored let follow = SpeechFollow()

    var isActive: Bool { mode != .idle }

    /// Whether message `id` is the one being read.
    func isReading(_ id: String) -> Bool { isActive && sourceID == id }
    /// Where each segment starts, as a share of the text, for the player's timeline.
    var segmentStarts: [Double] { prefixChars.dropLast().map { Double($0) / Double(totalChars) } }
    /// The segment being spoken, in the words the voice says.
    var nowSaying: String { segment.flatMap { segments.indices.contains($0) ? segments[$0].text : nil } ?? "" }
    /// Surfaced by the reader bar when the Mac couldn't produce audio.
    var speechError: String?
    /// True while the Mac is rendering audio and nothing is audible yet.
    private(set) var isLoading = false
    /// Set when the Mac engine is playing: a real clip has a duration, so the
    /// bar can show a timeline and seek to a position instead of a sentence.
    private(set) var duration: TimeInterval = 0
    var canSeek: Bool { duration > 0 }
    /// Mirrors the stored speed so the bar redraws when it changes; the
    /// preference itself is plain UserDefaults and observes nothing.
    private(set) var rate = SpeechPrefs.rate

    /// The readings being played one after another, if any (Catch up).
    @ObservationIgnored weak var run: SpeechRun?

    /// Sends a synthesis request to the Mac. Wired by AppModel so the store
    /// stays unaware of the client.
    @ObservationIgnored var requestSpeech: ((_ reqId: String, _ text: String) -> Void)?
    @ObservationIgnored private var clip: SpeechClip?
    @ObservationIgnored private var pendingReqId: String?
    /// Where the clip still rendering starts once it comes: a sentence tapped meanwhile.
    @ObservationIgnored private var pendingStart: Int?

    @ObservationIgnored private let synthesizer = AVSpeechSynthesizer()
    @ObservationIgnored private let forwarder = SpeechDelegate()
    @ObservationIgnored private(set) var segments: [SpeechSegment] = []
    @ObservationIgnored private(set) var marks: SpeechMarks?
    /// Characters before each segment, for the progress bar.
    @ObservationIgnored private var prefixChars: [Int] = []
    @ObservationIgnored private var totalChars = 0
    @ObservationIgnored private var index = 0
    @ObservationIgnored private var charsInCurrent = 0
    @ObservationIgnored private var elapsedAtSegmentStart: TimeInterval = 0
    @ObservationIgnored private var ticker: Task<Void, Never>?
    /// Bumped on every stop or restart. Callbacks for a superseded run carry an old
    /// generation and are ignored, so a cancel never clobbers the run that replaced
    /// it.
    @ObservationIgnored private var generation = 0
    @ObservationIgnored private var utterances: [ObjectIdentifier: (generation: Int, index: Int)] = [:]
    /// Quiet until a dictation is over.
    @ObservationIgnored private var held = false
    /// The in-flight Settings voice sample, which belongs to no reading session.
    @ObservationIgnored private var previewUtterance: ObjectIdentifier?

    init() {
        forwarder.store = self
        synthesizer.delegate = forwarder
        observeInterruptions()
        configureRemoteCommands()
    }

    // MARK: playback

    /// Start reading `markdown`, or stop if this source is already being read.
    func toggle(id: String, title: String, subtitle: String, markdown: String) {
        run?.speechTaken()
        if sourceID == id, isActive {
            stop()
            return
        }
        let segs = SpeechText.segments(markdown)
        guard !segs.isEmpty else {
            Haptics.warning()
            return
        }
        read(id: id, title: title, subtitle: subtitle, segments: segs, marks: SpeechMarks(markdown, segments: segs))
        Haptics.tap()
    }

    /// Read `segs` from segment `start`, in the voice Settings names or, with `onPhone`,
    /// the phone's own.
    func read(id: String, title: String, subtitle: String, segments segs: [SpeechSegment],
              marks: SpeechMarks? = nil, from start: Int = 0, onPhone: Bool = false) {
        stop()
        rate = SpeechPrefs.rate // Settings can have moved it since the last reading
        self.marks = marks
        segmentCount = segs.count
        follow.begin()
        segments = segs
        prefixChars = segs.reduce(into: [0]) { acc, s in acc.append(acc[acc.count - 1] + s.text.count) }
        totalChars = max(1, prefixChars[prefixChars.count - 1])
        self.title = title
        self.subtitle = subtitle
        sourceID = id

        if SpeechPrefs.engine == "mac", !onPhone {
            // The Mac renders the whole document in one clip, so nothing reports
            // per-word timing. The segments still let playback position map back to
            // a block by character offset — approximate, but at block granularity a
            // second of drift rarely crosses a paragraph.
            let reqId = UUID().uuidString
            pendingReqId = reqId
            pendingStart = start > 0 ? start : nil
            isLoading = true
            mode = .speaking
            // Marked while the Mac renders, so the reply shows where it starts.
            heard(start)
            updateNowPlaying()
            requestSpeech?(reqId, segs.map(\.text).joined(separator: " "))
            return
        }
        activateSession()
        speak(from: start)
        startTicker()
    }

    /// Speak a short sample in `voiceId` so a voice can be auditioned before it is
    /// chosen. Deliberately outside the reading state machine: no segments, no
    /// source, so `isActive` stays false and the reader bar doesn't flash up for a
    /// two-second sample.
    func preview(voiceId: String) {
        run?.speechTaken()
        stop()
        let utterance = AVSpeechUtterance(string: Self.previewText)
        utterance.voice = AVSpeechSynthesisVoice(identifier: voiceId) ?? SpeechPrefs.voice()
        utterance.rate = SpeechPrefs.utteranceRate(SpeechPrefs.rate)
        previewUtterance = ObjectIdentifier(utterance)
        activateSession()
        synthesizer.speak(utterance)
    }

    private static let previewText = "This is how your automation replies will sound."

    /// The Mac's answer to a `requestSpeech`. Replies for a superseded request
    /// are dropped — the user may have started reading something else.
    func receiveSpeech(reqId: String, audio: String?, error: String?) {
        guard reqId == pendingReqId else { return }
        pendingReqId = nil
        isLoading = false
        guard let audio, let data = Data(base64Encoded: audio) else {
            return fail(error ?? "Couldn't synthesize speech.")
        }
        let clip = SpeechClip { [weak self] in self?.ended() }
        do {
            try clip.load(data, rate: SpeechPrefs.rate)
        } catch {
            return fail("Couldn't play the audio the Mac sent back.")
        }
        if !held { activateSession() }
        self.clip = clip
        duration = clip.duration
        if let start = pendingStart { clip.seek(to: startTime(start, of: clip.duration)) }
        pendingStart = nil
        if !held { clip.play() }
        mode = held ? .paused : .speaking
        startTicker()
        refreshClipProgress()
        updateNowPlaying()
    }

    func stop() {
        generation += 1
        held = false
        utterances = [:]
        previewUtterance = nil
        ticker?.cancel()
        ticker = nil
        if synthesizer.isSpeaking || synthesizer.isPaused {
            synthesizer.stopSpeaking(at: .immediate)
        }
        clip?.stop()
        clip = nil
        pendingReqId = nil
        pendingStart = nil
        isLoading = false
        duration = 0
        segmentCount = 0
        segments = []
        prefixChars = []
        index = 0
        charsInCurrent = 0
        progress = 0
        elapsed = 0
        marks = nil
        heard(nil)
        sourceID = nil
        title = ""
        subtitle = ""
        mode = .idle
        guard run == nil else { return } // it keeps the audio and the Lock Screen between readings
        clearNowPlaying()
        deactivateSession()
    }

    /// The voice got to the end.
    private func ended() {
        stop()
        run?.speechEnded()
    }

    private func fail(_ error: String) {
        stop()
        if let run { run.speechFailed() } else { speechError = error }
    }

    func togglePause() {
        switch mode {
        case .speaking: pause()
        case .paused: resume()
        case .idle: break
        }
    }

    /// Move by whole segments. Going back mid-sentence restarts the current one
    /// first, which is what "previous" means everywhere else.
    func skip(_ delta: Int) {
        // A rendered clip has a timeline, so skip means seconds, not sentences.
        if let clip {
            clip.seek(by: TimeInterval(delta) * 15)
            refreshClipProgress()
            return
        }
        // While the Mac renders, its clip is about to take over; the lock screen's
        // next/previous commands can still land here.
        guard isActive, !segments.isEmpty, pendingReqId == nil else { return }
        var target = index + delta
        if delta < 0, elapsed - elapsedAtSegmentStart > 3 { target = index }
        let wasPaused = mode == .paused
        speak(from: max(0, min(segments.count - 1, target)))
        if wasPaused { startTicker() }
        updateNowPlaying()
    }

    /// Read on from a tap at `offset` in block `block`'s words, in the message being read.
    func jump(block: Int, offset: Int) {
        guard isActive, let target = marks?.segment(block: block, at: offset) else { return }
        Haptics.tap()
        follow.back()
        if pendingReqId != nil {
            pendingStart = target
            heard(target)
            return
        }
        if let clip {
            clip.seek(to: startTime(target, of: clip.duration))
            if mode == .paused { resume() }
            refreshClipProgress()
            return
        }
        speak(from: target)
        startTicker()
    }

    /// Where segment `i` starts in a clip `duration` long, by its share of the text: a
    /// character in, so finding the segment again from that time lands on it, not the
    /// one before.
    private func startTime(_ i: Int, of duration: TimeInterval) -> TimeInterval {
        guard prefixChars.indices.contains(i) else { return 0 }
        return Double(prefixChars[i] + 1) / Double(totalChars) * duration
    }

    /// Scrub to a position. Only meaningful on the Mac engine.
    func seek(to time: TimeInterval) {
        guard let clip else { return }
        clip.seek(to: time)
        refreshClipProgress()
    }

    private func refreshClipProgress() {
        guard let clip else { return }
        elapsed = clip.currentTime
        duration = clip.duration
        progress = clip.duration > 0 ? min(1, clip.currentTime / clip.duration) : 0
        heard(segmentAt(progress))
    }

    /// Where the voice is, for the reader's highlight and a reply's marks; the word in
    /// segment `segment` when the voice says which.
    private func heard(_ at: Int?, word: NSRange? = nil) {
        if at != segment { segment = at }
        let block = at.flatMap { segments.indices.contains($0) ? segments[$0].blockID : nil }
        if block != speakingBlock { speakingBlock = block }
        let mark = at.flatMap { marks?.mark(segment: $0, word: word) }
        if mark != self.mark { self.mark = mark }
    }

    /// Which segment a fraction through the clip lands in, by character offset.
    /// Assumes a roughly uniform speaking rate — the only option when the engine
    /// reports no timings.
    private func segmentAt(_ fraction: Double) -> Int? {
        guard !segments.isEmpty, totalChars > 0 else { return nil }
        let target = Double(totalChars) * min(max(0, fraction), 1)
        var seen = 0
        for (i, segment) in segments.enumerated() {
            seen += segment.text.count
            if Double(seen) >= target { return i }
        }
        return segments.count - 1
    }

    func setRate(_ rate: Double) {
        SpeechPrefs.rate = rate
        self.rate = rate
        guard isActive else { return }
        // A clip changes speed in place. Re-queueing utterances here instead would
        // start the on-device voice over the top of the audio already playing.
        if let clip {
            clip.setRate(rate)
            return
        }
        // The Mac's clip, still rendering, picks the new rate up when it arrives.
        guard pendingReqId == nil else { return }
        let wasPaused = mode == .paused
        speak(from: index) // rate is fixed per utterance, so re-queue from here
        if wasPaused { startTicker() }
    }

    func pause() {
        guard mode == .speaking else { return }
        if let clip {
            clip.pause()
            mode = .paused
            ticker?.cancel()
            ticker = nil
            updateNowPlaying()
            return
        }
        synthesizer.pauseSpeaking(at: .word)
        mode = .paused
        ticker?.cancel()
        ticker = nil
        updateNowPlaying()
    }

    /// Quiet while the microphone is open, which can't share the audio, and on again
    /// after, unless it was stopped or already paused.
    func quiet(_ on: Bool) {
        if on {
            guard isActive else { return stop() }
            guard mode == .speaking else { return }
            if pendingReqId == nil {
                pause()
                // The microphone takes the audio from the voice, which can't pick up in the
                // middle of a word afterwards: it starts the sentence again.
                if clip == nil { drop() }
            }
            held = true
        } else if held {
            held = false
            resume()
        }
    }

    /// Forget what's queued in the voice.
    private func drop() {
        generation += 1
        utterances = [:]
        if synthesizer.isSpeaking || synthesizer.isPaused {
            synthesizer.stopSpeaking(at: .immediate)
        }
    }

    func resume() {
        guard mode == .paused, !held else { return }
        activateSession()
        if let clip {
            clip.play()
            mode = .speaking
            startTicker()
            updateNowPlaying()
            return
        }
        if utterances.isEmpty { speak(from: index) } else { synthesizer.continueSpeaking() }
        mode = .speaking
        startTicker()
        updateNowPlaying()
    }

    /// Queue every remaining segment at once and let the synthesizer run them back
    /// to back; a jump re-queues from the new position.
    private func speak(from start: Int) {
        drop()
        index = start
        charsInCurrent = 0
        elapsedAtSegmentStart = elapsed
        heard(start)
        updateProgress()
        guard !held else { return }

        let voice = SpeechPrefs.voice()
        let rate = SpeechPrefs.utteranceRate(SpeechPrefs.rate)
        for i in start..<segments.count {
            let utterance = AVSpeechUtterance(string: segments[i].text)
            utterance.voice = voice
            utterance.rate = rate
            utterance.postUtteranceDelay = segments[i].pause
            utterances[ObjectIdentifier(utterance)] = (generation, i)
            synthesizer.speak(utterance)
        }
        mode = .speaking
        updateNowPlaying()
    }

    private func startTicker() {
        ticker?.cancel()
        ticker = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 500_000_000)
                guard let self, !Task.isCancelled else { return }
                if self.mode == .speaking {
                    if self.clip != nil { self.refreshClipProgress() } else { self.elapsed += 0.5 }
                }
            }
        }
    }

    // MARK: synthesizer callbacks

    fileprivate func didStart(_ utterance: AVSpeechUtterance) {
        guard let info = utterances[ObjectIdentifier(utterance)], info.generation == generation else { return }
        index = info.index
        charsInCurrent = 0
        elapsedAtSegmentStart = elapsed
        heard(info.index)
        updateProgress()
    }

    fileprivate func willSpeak(range: NSRange, utterance: AVSpeechUtterance) {
        guard let info = utterances[ObjectIdentifier(utterance)], info.generation == generation else { return }
        charsInCurrent = range.location + range.length
        heard(info.index, word: range)
        updateProgress()
    }

    fileprivate func didFinish(_ utterance: AVSpeechUtterance) {
        if previewUtterance == ObjectIdentifier(utterance) {
            previewUtterance = nil
            if mode == .idle { deactivateSession() } // hand audio back to whatever was playing
            return
        }
        guard let info = utterances[ObjectIdentifier(utterance)], info.generation == generation else { return }
        guard info.index == segments.count - 1 else { return }
        ended()
    }

    private func updateProgress() {
        guard !segments.isEmpty, prefixChars.indices.contains(index) else {
            progress = 0
            return
        }
        let spoken = prefixChars[index] + min(charsInCurrent, segments[index].text.count)
        progress = min(1, Double(spoken) / Double(totalChars))
    }
}

/// AVSpeechSynthesizerDelegate is not main-actor bound, so callbacks land here and
/// hop to the store rather than forcing the store off its actor.
private final class SpeechDelegate: NSObject, AVSpeechSynthesizerDelegate {
    weak var store: SpeechStore?

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        Task { @MainActor [store] in store?.didStart(utterance) }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                           willSpeakRangeOfSpeechString characterRange: NSRange,
                           utterance: AVSpeechUtterance) {
        Task { @MainActor [store] in store?.willSpeak(range: characterRange, utterance: utterance) }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor [store] in store?.didFinish(utterance) }
    }
}
