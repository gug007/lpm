package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.ConversationPage
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.ConversationUpdate
import cx.lpm.mobile.core.model.RecentAnswer
import cx.lpm.mobile.core.model.TakenBack
import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.UndoPlan
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import java.util.Base64
import kotlinx.serialization.json.JsonObject

/** A watched conversation: its newest entries, then what changes. */
data class ConversationPush(val update: ConversationUpdate) : Inbound

/** The entries before one; [page] null when the Mac refused. */
data class ConversationPageReply(val reqId: String, val page: ConversationPage?) : Inbound

/** The chat's pins once one was added or taken off; [pins] null when the Mac refused. */
data class ConversationPinsReply(
    val reqId: String,
    val pins: List<ConversationPin>?,
    val error: String?
) : Inbound

/** The chat's videos once one was asked for or taken away; [videos] null when the Mac refused. */
data class AnswerVideosReply(
    val reqId: String,
    val videos: List<AnswerVideo>?,
    val error: String?
) : Inbound

/** What a tool call was given and what came back; [parts] null when the Mac refused. */
data class ConversationDetailReply(
    val reqId: String,
    val parts: List<ConversationPart>?,
    val error: String?
) : Inbound

/** An image attached to a prompt; [data] null when the Mac refused or sent none. */
class ConversationImageReply(val reqId: String, val data: ByteArray?, val error: String?) : Inbound

/** What became of a message to take back; [taken] null when it couldn't be tried. */
data class TakeBackReply(val reqId: String, val taken: TakenBack?, val error: String?) : Inbound

/** An agent tab's latest answers, newest first; null when the Mac refused. */
data class AnswersReply(val reqId: String, val answers: List<RecentAnswer>?) : Inbound {
    /** The newest answer's words; null when the Mac refused or it has none. */
    val newest: String? get() = answers?.firstOrNull()?.text
}

/** The turns a tab can undo, newest first; [turns] null when the Mac refused. */
data class UndoTurnsReply(val reqId: String, val turns: List<TurnCheckpoint>?, val error: String?) :
    Inbound

/** What undoing a turn, or one file of it, would do; [plan] null when the Mac couldn't tell. */
data class UndoTurnPlanReply(val reqId: String, val plan: UndoPlan?, val error: String?) : Inbound

/** A turn or its file undone, with the copy that brings it back; [error] when it wasn't. */
data class UndoTurnReply(val reqId: String, val undo: String?, val error: String?) : Inbound

/** The files back as they were before an undo, or why not. */
data class UndoTurnRedoReply(val reqId: String, val error: String?) : Inbound

internal val conversationParsers = parsers {
    put("answers") { o ->
        AnswersReply(
            reqId = Wire.reqIdString(o["reqId"]),
            answers = o.objects("answers").orEmpty().map(RecentAnswer::parse).takeIf { o.ok }
        )
    }
    put("conversation") { o -> ConversationPush(ConversationUpdate.parse(o)) }
    put("undoTurns") { o ->
        UndoTurnsReply(
            reqId = Wire.reqIdString(o["reqId"]),
            turns = if (o.ok) {
                o.objects(
                    "turns"
                ).orEmpty().mapNotNull(TurnCheckpoint::parse)
            } else {
                null
            },
            error = o.failure("The turns couldn't be read.")
        )
    }
    put("undoTurnPlan", ::undoPlan)
    put("undoFilePlan", ::undoPlan)
    put("undoTurn") { o -> undone(o, "The turn couldn't be undone.") }
    put("undoFile") { o -> undone(o, "The file couldn't be undone.") }
    put("undoTurnRedo") { o ->
        UndoTurnRedoReply(
            reqId = Wire.reqIdString(o["reqId"]),
            error = o.failure("The files couldn't be brought back.")
        )
    }
    put("conversationPage") { o ->
        ConversationPageReply(
            reqId = Wire.reqIdString(o["reqId"]),
            page = if (o.ok) ConversationPage.parse(o) else null
        )
    }
    put("conversationPin", ::conversationPins)
    put("conversationUnpin", ::conversationPins)
    put("answerVideo", ::answerVideos)
    put("answerVideoRemake", ::answerVideos)
    put("answerVideoRemove", ::answerVideos)
    put("conversationDetail") { o ->
        ConversationDetailReply(
            reqId = Wire.reqIdString(o["reqId"]),
            parts = if (o.ok) {
                o.objects("parts").orEmpty().map(ConversationPart::parse)
            } else {
                null
            },
            error = o.failure("Couldn't read this step.")
        )
    }
    put("takeBack") { o ->
        val taken = if (o.ok) TakenBack.of(o.string("taken")) else null
        TakeBackReply(
            reqId = Wire.reqIdString(o["reqId"]),
            taken = taken,
            error = if (taken == null) {
                o.string("error") ?: "The Mac couldn't take it back."
            } else {
                null
            }
        )
    }
    put("conversationImage") { o ->
        val data = if (o.ok) o.string("data")?.let(::decodeBase64) else null
        ConversationImageReply(
            reqId = Wire.reqIdString(o["reqId"]),
            data = data,
            error = if (data != null) null else o.string("error") ?: "Couldn't load the image."
        )
    }
}

private fun conversationPins(o: JsonObject) = ConversationPinsReply(
    reqId = Wire.reqIdString(o["reqId"]),
    pins = if (o.ok) ConversationPin.list(o).orEmpty() else null,
    error = o.failure("Couldn't change the pins.")
)

private fun answerVideos(o: JsonObject) = AnswerVideosReply(
    reqId = Wire.reqIdString(o["reqId"]),
    videos = if (o.ok) AnswerVideo.list(o).orEmpty() else null,
    error = o.failure("Couldn't make the video.")
)

private fun undoPlan(o: JsonObject): UndoTurnPlanReply {
    val plan = if (o.ok) o.obj("plan")?.let(UndoPlan::parse) else null
    return UndoTurnPlanReply(
        reqId = Wire.reqIdString(o["reqId"]),
        plan = plan,
        error = if (plan == null) {
            o.string("error") ?: "Couldn't tell what undoing would do."
        } else {
            null
        }
    )
}

private fun undone(o: JsonObject, failed: String) = UndoTurnReply(
    reqId = Wire.reqIdString(o["reqId"]),
    undo = if (o.ok) o.string("undo") else null,
    error = o.failure(failed)
)

private fun decodeBase64(text: String): ByteArray? =
    runCatching { Base64.getDecoder().decode(text) }.getOrNull()
