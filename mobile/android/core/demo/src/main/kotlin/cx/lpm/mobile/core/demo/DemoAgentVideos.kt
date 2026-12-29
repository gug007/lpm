package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.VideoRequest

// Demo Mode's videos asked for in a chat, kept per tab. As with an answer's, the demo makes
// none: one goes through its steps in seconds and ends as the sample.

/** The first step with something to see. */
private const val SCENES = 2

/** What the agent says to a prompt that asks for a video; null for any other. */
internal fun videoReply(prompt: String): String? =
    VideoRequest.read(prompt)?.about?.ifEmpty { null }?.let {
        "I'm making the video now. You can watch it here as soon as it's ready."
    }

/** Has a prompt that asks for a video start one, as explaincast does. */
internal fun DemoServer.demoFilm(id: String, prompt: String) {
    val about = VideoRequest.read(prompt)?.about?.ifEmpty { null } ?: return
    world.answerVideosMade += 1
    val video = "demo-agent-video-${world.answerVideosMade}"
    world.agentVideos[id] = world.agentVideos[id].orEmpty() + mapOf(
        "id" to video,
        "title" to about.lineSequence().first(),
        "stage" to "making",
        "step" to 0,
        "runAt" to nowMillis()
    )
    pushAgentVideos(id)
    advanceAgentVideo(id, video)
}

private fun DemoServer.advanceAgentVideo(id: String, video: String) {
    after(STEP_SECONDS) {
        val videos = world.agentVideos[id].orEmpty()
        val now = videos.firstOrNull { it["id"] == video } ?: return@after
        val step = (now["step"] as Int) + 1
        val next = if (step < STEPS) {
            val seen = if (step >= SCENES) mapOf("still" to ANSWER_VIDEO_STILL_PATH) else emptyMap()
            advanceAgentVideo(id, video)
            now + mapOf("step" to step, "now" to doing(step)) + seen
        } else {
            now - "now" + SAMPLE.filterKeys { it in setOf("stage", "title", "media") }
        }
        world.agentVideos[id] = videos.map { if (it["id"] == video) next else it }
        pushAgentVideos(id)
    }
}

private fun DemoServer.pushAgentVideos(id: String) {
    if (id !in world.conversationWatches) return
    push(
        conversationFrame(id, reset = false, items = emptyList()) +
            ("agentVideos" to world.agentVideos[id].orEmpty())
    )
}
