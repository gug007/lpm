import Foundation

/// Asking an agent to answer with a narrated video instead of text. Kept in
/// step with the desktop's `videoRequest.ts`, so a prompt reads the same
/// whichever screen sent it.
enum VideoRequest {
    static let skill = "explaincast"
    private static let call = "^\\s*[/$]\(skill)(\\s|$)"

    /// The prompt as the agent receives it. Claude Code runs a skill as `/name`;
    /// every other agent takes the `$name` skill mention. A prompt that already
    /// calls the skill goes through untouched, so it is never wrapped twice. Normal
    /// quality goes unsaid, and one written in the prompt wins.
    static func build(cli: String, prompt: String, quality: VideoQuality = .normal) -> String {
        if prompt.range(of: call, options: .regularExpression) != nil { return prompt }
        let command = (cli == "claude" ? "/" : "$") + skill
        let named = prompt.range(of: "(^|\\s)--quality\\b", options: .regularExpression) != nil
        let asked = quality == .normal || named ? "" : " --quality \(quality.rawValue)"
        return "\(command) \(prompt.trimmingCharacters(in: .whitespacesAndNewlines))\(asked)"
    }

    /// What a video is asked to be about, as it was typed, and how good, nil when the
    /// prompt named no quality.
    struct Read: Equatable {
        let about: String
        let quality: VideoQuality?
    }

    /// The request `build` made, or the person typed, read back into what it's about; nil
    /// for a prompt that asks for no video.
    static func read(_ prompt: String) -> Read? {
        guard let command = prompt.range(of: call, options: .regularExpression) else { return nil }
        var about = String(prompt[command.upperBound...])
        var quality: VideoQuality?
        if let asked = about.range(of: "(^|\\s)--quality[ =](low|normal|high)(?=\\s|$)", options: .regularExpression) {
            quality = VideoQuality.allCases.first { about[asked].hasSuffix($0.rawValue) }
            about.removeSubrange(asked)
        }
        return Read(about: about.trimmingCharacters(in: .whitespacesAndNewlines), quality: quality)
    }
}
