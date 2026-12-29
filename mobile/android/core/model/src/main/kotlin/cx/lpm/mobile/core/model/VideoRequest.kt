package cx.lpm.mobile.core.model

/**
 * Asking an agent to answer with a narrated video instead of text. Kept in step with
 * the desktop's `videoRequest.ts` and iOS's `VideoRequest.swift`, so a prompt reads
 * the same whichever screen sent it.
 */
object VideoRequest {
    const val SKILL = "explaincast"

    private val alreadyACall = Regex("""^\s*[/$]""" + SKILL + """(\s|$)""")
    private val namesQuality = Regex("""(^|\s)--quality\b""")
    private val quality = Regex("""(^|\s)--quality[ =](low|normal|high)(?=\s|$)""")

    /**
     * The prompt as the agent receives it. Claude Code runs a skill as `/name`; every
     * other agent takes the `$name` skill mention. A prompt that already calls the
     * skill goes through untouched, so it is never wrapped twice. Normal quality goes
     * unsaid, and one written in the prompt wins.
     */
    fun build(cli: String, prompt: String, quality: VideoQuality = VideoQuality.NORMAL): String {
        if (alreadyACall.containsMatchIn(prompt)) return prompt
        val call = (if (cli == "claude") "/" else "$") + SKILL
        val unsaid = quality == VideoQuality.NORMAL || namesQuality.containsMatchIn(prompt)
        val asked = if (unsaid) "" else " --quality ${quality.id}"
        return "$call ${prompt.trim()}$asked"
    }

    /**
     * What a video is asked to be [about], as it was typed, and how good, null when the
     * prompt named no quality.
     */
    data class Read(val about: String, val quality: VideoQuality?)

    /**
     * The request [build] made, or the person typed, read back into what it's about; null
     * for a prompt that asks for no video.
     */
    fun read(prompt: String): Read? {
        val call = alreadyACall.find(prompt) ?: return null
        val about = prompt.substring(call.range.last + 1)
        val asked = quality.find(about) ?: return Read(about.trim(), null)
        return Read(about.removeRange(asked.range).trim(), VideoQuality.of(asked.groupValues[2]))
    }
}
