package cx.lpm.mobile.core.model

/** The videos the agent makes for one prompt, in their place among a chat's rows. */
data class AgentVideoPlace(
    /** The prompt's entry. */
    val prompt: String,
    val ids: List<String>,
    /** When it was sent, in epoch ms. */
    val since: Long
) {
    /** What says where the videos go, which changes far less than how far they are. */
    data class Key(
        val id: String,
        val stage: AnswerVideo.Stage,
        val runAt: Long,
        val path: String?
    ) {
        constructor(video: AgentVideo) :
            this(video.id, video.stage, video.runAt, video.media?.path)
    }
}

/**
 * These rows of [items] with the videos the agent makes, each at the end of what came of
 * the prompt its newest run is for: the agent often goes on in turns of its own while one
 * renders, and the video stays under all of them until a reply shows the finished file. One
 * that came to nothing goes once the person has gone on.
 */
fun List<ConversationRow>.with(
    videos: List<AgentVideoPlace.Key>,
    items: List<ConversationItem>
): List<ConversationRow> {
    if (videos.isEmpty()) return this
    val nexts = LinkedHashMap<String, String?>()
    val places = LinkedHashMap<String, AgentVideoPlace>()
    for (video in videos) {
        val from = items.indexOfLast { it.isPrompt && (it.at ?: Long.MAX_VALUE) <= video.runAt }
        val prompt = items.getOrNull(from) ?: continue
        val to = (from + 1..items.lastIndex).firstOrNull { items[it].isPrompt }
        if (video.stage == AnswerVideo.Stage.Failed && to != null) continue
        val came = items.subList(from, to ?: items.size)
        val told = video.stage == AnswerVideo.Stage.Ready &&
            came.any { item -> item.media.any { it.path == video.path } }
        if (told) continue
        val place = places[prompt.id] ?: AgentVideoPlace(prompt.id, emptyList(), prompt.at ?: 0)
        places[prompt.id] = place.copy(ids = place.ids + video.id)
        nexts[prompt.id] = to?.let { items[it].id }
    }
    val rows = toMutableList()
    for (place in places.values) {
        val next = nexts[place.prompt]
        var at = rows.indexOfFirst { it.id == next }.takeIf { it >= 0 } ?: rows.size
        while (at > 0 && rows[at - 1].isBetweenTurns) at -= 1
        rows.add(at, ConversationRow.Videos(place))
    }
    return rows
}

/** A line that stands between one turn and the next. */
val ConversationRow.isBetweenTurns: Boolean
    get() = this is ConversationRow.Day || this is ConversationRow.Gap ||
        this is ConversationRow.Fork
