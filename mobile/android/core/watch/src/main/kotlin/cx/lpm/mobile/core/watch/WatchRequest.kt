package cx.lpm.mobile.core.watch

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * What lpm Link on the watch asks lpm Link on the phone over the Wearable Data Layer
 * (iOS `WatchRequest`). The watch never reaches a Mac itself: the phone answers each
 * from what it holds or carries it to the Mac the way a notification's button does.
 */
@Serializable
sealed interface WatchRequest {
    /** Who needs you, and the agents at work. */
    @Serializable
    @SerialName("list")
    data object Items : WatchRequest

    /**
     * Press `action` on `item` of that list, with the words a text button takes, to the
     * question the item [asked] on the watch: it may ask another one by now.
     */
    @Serializable
    @SerialName("answer")
    data class Answer(
        val item: String,
        val action: String,
        val text: String? = null,
        val asked: WatchQuestion? = null
    ) : WatchRequest

    /** Talk: what the Mac would do for `text`, or its answer to it. */
    @Serializable
    @SerialName("talkPlan")
    data class TalkPlan(val text: String) : WatchRequest

    /** Talk: run the plan the watch showed. */
    @Serializable
    @SerialName("talkRun")
    data class TalkRun(val plan: String) : WatchRequest

    /** Talk: fill what the plan lacks (its project, or its agent's tab) with `option`. */
    @Serializable
    @SerialName("talkPick")
    data class TalkPick(val plan: String, val option: String) : WatchRequest
}

@Serializable
data class WatchReply(
    val items: List<WatchItem>? = null,
    /** With [items]: the agents at work; null with none, or from an older phone. */
    val working: WatchWorking? = null,
    /** With [items]: the phone has no Mac to hear from, nor the demo. */
    val noMac: Boolean = false,
    val plan: WatchPlan? = null,
    /** Talk: what the Mac answered a question with. */
    val answer: WatchAnswer? = null,
    /** What went wrong, in a sentence for the user; null when it went through. */
    val error: String? = null
) {
    companion object {
        fun failed(error: String) = WatchReply(error = error)
    }
}
