package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.model.VideoQuality

/**
 * Asking an agent to answer with a narrated video instead of text. Kept in step with
 * the desktop's `videoRequest.ts` and iOS's `VideoRequest.swift`, so a prompt reads
 * the same whichever screen sent it.
 */
object VideoRequest {
    const val SKILL = "explaincast"

    private val alreadyACall = Regex("""^\s*[/$]""" + SKILL + """(\s|$)""")
    private val namesQuality = Regex("""(^|\s)--quality\b""")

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
}
