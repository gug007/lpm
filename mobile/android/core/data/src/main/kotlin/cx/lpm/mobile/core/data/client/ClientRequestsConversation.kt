package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.AgentSession
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.ConversationKept
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.protocol.Wire

// An agent tab's conversation. Live like a subscription: a frame is worth nothing on a
// later link, which asks again.

fun LpmClient.requestAnswers(id: String, project: String, limit: Int, reqId: String) =
    sendLive(Wire.answers(id, project, limit, reqId))

fun LpmClient.requestLastAnswer(session: AgentSession, project: String, reqId: String) =
    sendLive(Wire.lastAnswer(session.provider, session.sessionId, project, reqId))

fun LpmClient.watchConversation(id: String, project: String, agent: String? = null) =
    sendLive(Wire.conversationWatch(id, project, agent))

fun LpmClient.unwatchConversation(id: String, agent: String? = null) =
    sendLive(Wire.conversationUnwatch(id, agent))

fun LpmClient.keepConversation(id: String, kept: ConversationKept, agent: String? = null) =
    sendLive(Wire.conversationKept(id, kept, agent))

fun LpmClient.requestConversationPage(
    id: String,
    project: String,
    before: String,
    reqId: String,
    agent: String? = null,
    until: String? = null
) = sendLive(Wire.conversationPage(id, project, before, reqId, agent, until))

fun LpmClient.pinConversation(
    id: String,
    project: String,
    item: String,
    at: Long?,
    text: String,
    reqId: String
) = sendLive(Wire.conversationPin(id, project, item, at, text, reqId))

fun LpmClient.unpinConversation(id: String, project: String, item: String, reqId: String) =
    sendLive(Wire.conversationUnpin(id, project, item, reqId))

fun LpmClient.makeAnswerVideo(
    id: String,
    project: String,
    item: String,
    depth: AnswerVideoDepth,
    quality: VideoQuality?,
    reqId: String
) = sendLive(Wire.answerVideo(id, project, item, depth.id, quality?.id, reqId))

fun LpmClient.remakeAnswerVideo(
    id: String,
    project: String,
    video: String,
    quality: VideoQuality,
    reqId: String
) = sendLive(Wire.answerVideoRemake(id, project, video, quality.id, reqId))

fun LpmClient.removeAnswerVideo(id: String, video: String, reqId: String) =
    sendLive(Wire.answerVideoRemove(id, video, reqId))

fun LpmClient.requestConversationDetail(
    id: String,
    project: String,
    item: String,
    reqId: String,
    agent: String? = null,
    whole: Boolean = false
) = sendLive(Wire.conversationDetail(id, project, item, reqId, agent, whole))

fun LpmClient.takeBack(
    project: String,
    terminalId: String,
    queued: List<String>,
    at: Int,
    reqId: String
) = sendLive(Wire.takeBack(project, terminalId, queued, at, reqId))

fun LpmClient.requestConversationImage(
    id: String,
    project: String,
    item: String,
    index: Int,
    reqId: String,
    agent: String? = null
) = sendLive(Wire.conversationImage(id, project, item, index, reqId, agent))

fun LpmClient.chatModel(project: String, terminalId: String, reqId: String) =
    send(Wire.chatModel(project, terminalId, reqId))

fun LpmClient.setChatModel(
    project: String,
    terminalId: String,
    model: String,
    effort: String,
    reqId: String
) = send(Wire.setChatModel(project, terminalId, model, effort, reqId))
