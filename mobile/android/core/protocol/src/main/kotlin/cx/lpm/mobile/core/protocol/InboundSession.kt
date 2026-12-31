package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.AgentStatusGroup
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.CLAUDE_MAIN_LOGIN
import cx.lpm.mobile.core.model.ChatModel
import cx.lpm.mobile.core.model.ConversationMode
import cx.lpm.mobile.core.model.GenerateRequest
import cx.lpm.mobile.core.model.LimitReminder
import cx.lpm.mobile.core.model.LimitsSnapshot
import cx.lpm.mobile.core.model.MacBuild
import cx.lpm.mobile.core.model.MacDisk
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.core.model.MacPower
import cx.lpm.mobile.core.model.MacUpdateCheck
import cx.lpm.mobile.core.model.MacUpdateStep
import cx.lpm.mobile.core.model.MachinePairOffer
import cx.lpm.mobile.core.model.RemoteMachine
import cx.lpm.mobile.core.model.ScheduledUpdate
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.core.model.USAGE_GENERIC_ERROR
import cx.lpm.mobile.core.model.WakeTarget
import cx.lpm.mobile.core.model.WeeklyRecap
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.list
import cx.lpm.mobile.core.model.long
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.reqIdString
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings

internal val sessionParsers = parsers {
    put("paired") { o ->
        Inbound.Paired(
            deviceId = o.str("deviceId"),
            token = o.str("token"),
            serverId = o.string("serverId"),
            serverName = o.string("serverName"),
            hosts = o.strings("hosts").orEmpty(),
            platform = o.string("platform"),
            build = MacBuild.parse(o),
            features = o.strings("features").orEmpty().toSet()
        )
    }
    put("pairPending") { o -> Inbound.PairPending(matchCode = o.str("matchCode")) }
    put("pairDenied") { o ->
        Inbound.PairDenied(reason = o.string("reason") ?: "declined", message = o.string("message"))
    }
    put("ready") { o ->
        Inbound.Ready(
            serverId = o.string("serverId"),
            serverName = o.string("serverName"),
            hosts = o.strings("hosts").orEmpty(),
            platform = o.string("platform"),
            build = MacBuild.parse(o),
            features = o.strings("features").orEmpty().toSet(),
            wake = o.objects("wake").orEmpty().mapNotNull(WakeTarget::parse),
            launcher = o.int("launcher")
        )
    }
    put("bye") { o -> Inbound.Bye(reason = o.str("reason"), at = o.long("at")) }
    put("error") { o -> Inbound.Error(o.string("error") ?: "error") }
    put("pong") { Inbound.Pong }
    put("apnsToken") { o -> Inbound.ApnsToken(ok = o.ok) }
    put("pushToken") { o -> Inbound.PushToken(ok = o.ok) }
    put("answerAgent") { o ->
        Inbound.AnswerAgent(
            reqId = o["reqId"].reqIdString(),
            error = o.failure("The Mac couldn't send it.")
        )
    }
    put("rewindAgent") { o ->
        Inbound.RewindAgent(
            reqId = o["reqId"].reqIdString(),
            error = o.failure("Claude couldn't rewind."),
            undo = if (o.ok) o.string("undo") else null,
            filesError = if (o.ok) o.string("filesError") else null
        )
    }
    put("stopAgent") { o ->
        Inbound.StopAgent(
            reqId = o["reqId"].reqIdString(),
            back = if (o.ok) o.bool("back") ?: false else null
        )
    }
    put("setAgentMode") { o ->
        Inbound.AgentMode(
            reqId = o["reqId"].reqIdString(),
            mode = if (o.ok) o.obj("mode")?.let(ConversationMode::parse) else null,
            error = o.failure("The mode couldn't be switched.")
        )
    }
    listOf("chatModel", "setChatModel").forEach { verb ->
        put(verb) { o ->
            Inbound.ChatModelReply(
                reqId = o["reqId"].reqIdString(),
                model = if (o.ok) o.obj("model")?.let(ChatModel::parse) else null,
                error = o.failure("The model couldn't be switched.")
            )
        }
    }
    put("agentStatus") { o ->
        Inbound.AgentStatus(
            reqId = o["reqId"].reqIdString(),
            reply = if (o.ok) {
                AgentStatusReply.Read(o.list("groups", AgentStatusGroup::parse))
            } else {
                AgentStatusReply.Failed(o.string("error") ?: "Claude's status couldn't be read.")
            }
        )
    }
    put("agentDialog") { o -> Inbound.AgentDialog(AgentDialogRead.parse(o)) }
    put("liveActivity") { o -> Inbound.LiveActivity(ok = o.ok) }
    put("stats") { o ->
        Inbound.Stats(
            stats = if (o.ok) AgentStats.parse(o.obj("stats") ?: emptyObject, reply = o) else null,
            error = o.failure("Couldn't load stats.")
        )
    }
    put("weeklyRecap") { o ->
        val period = o.str("period").ifEmpty { "week" }
        Inbound.WeeklyRecap(
            week = o.str("week"),
            period = period,
            recap = if (o.ok) WeeklyRecap.parse(o.obj("recap") ?: emptyObject) else null,
            error = o.failure("Couldn't read the $period.")
        )
    }
    put("limits") { o ->
        Inbound.Limits(
            snapshot = if (o.ok) LimitsSnapshot.parse(o) else null,
            error = o.failure(USAGE_GENERIC_ERROR)
        )
    }
    put("limits-changed") { o -> Inbound.LimitsChanged(LimitsSnapshot.parse(o)) }
    put("readUsage") { o ->
        Inbound.ReadUsage(
            account = o.string("account") ?: CLAUDE_MAIN_LOGIN,
            error = if (o.ok) null else o.string("error") ?: "Couldn't read this account."
        )
    }
    put("limitReminders") { o ->
        Inbound.LimitReminders(
            reminders = o.objects("reminders").orEmpty().mapNotNull(LimitReminder::parse),
            error = if (o.bool("ok") == false) o.string("error") ?: USAGE_GENERIC_ERROR else null
        )
    }
    put("generateRequests") { o ->
        Inbound.GenerateRequests(o.objects("requests").orEmpty().mapNotNull(GenerateRequest::parse))
    }
    put("answerGenerate") { o ->
        Inbound.AnswerGenerate(id = o.str("id"), error = o.failure("The Mac couldn't answer it."))
    }
    put("signinRequests") { o ->
        Inbound.SignInRequests(o.objects("requests").orEmpty().mapNotNull(SignInRequest::parse))
    }
    put("answerSignin") { o ->
        Inbound.AnswerSignIn(id = o.str("id"), error = o.failure("The Mac couldn't answer it."))
    }
    put("stopSignins") { o ->
        Inbound.StopSignins(
            changed = o.int("changed") ?: 0,
            error = o.failure("The Mac couldn't stop them.")
        )
    }
    put("wake") { o -> Inbound.Wake(ok = o.ok) }
    put("ttsSpeak") { o ->
        Inbound.TtsSpeak(
            reqId = o.str("reqId"),
            audio = if (o.ok) o.string("audio") else null,
            error = o.failure("Couldn't synthesize speech.")
        )
    }
    put("machines") { o -> Inbound.Machines(o.list("machines", RemoteMachine::parse)) }
    put("machinePair") { o ->
        Inbound.MachinePair(
            slug = o.str("slug"),
            offer = if (o.ok) MachinePairOffer.parse(o) else null,
            error = o.failure("Couldn't get a pairing code.")
        )
    }
    put("updateCheck") { o -> Inbound.UpdateCheck(MacUpdateCheck.parse(o)) }
    put("updateProgress") { o -> Inbound.UpdateProgress(MacUpdateStep.parse(o)) }
    put("updateInstall") { o ->
        Inbound.UpdateInstall(
            cancelled = o.bool("cancelled") ?: false,
            error = o.failure("The update didn't start.")
        )
    }
    put("updateCancel") { o -> Inbound.UpdateCancel(stopping = o.bool("stopping") ?: false) }
    put("updateScheduled") { o ->
        Inbound.UpdateScheduled(o.obj("scheduled")?.let(ScheduledUpdate::parse))
    }
    put("updateSchedule") { o ->
        Inbound.UpdateSchedule(
            scheduled = if (o.ok) o.obj("scheduled")?.let(ScheduledUpdate::parse) else null,
            error = o.failure("The update couldn't be scheduled.")
        )
    }
    put("updateUnschedule") { o ->
        Inbound.UpdateUnschedule(cancelled = o.bool("cancelled") ?: false)
    }
    put("keepAwake") { o -> Inbound.KeepAwake(o.obj("state")?.let(MacKeepAwake::parse)) }
    put("keepAwakeSet") { o ->
        Inbound.KeepAwakeSet(
            state = o.obj("state")?.let(MacKeepAwake::parse),
            error = o.failure("That change didn't go through.")
        )
    }
    put("launchLpm") { o -> Inbound.LaunchLpm(error = o.failure("lpm didn't start.")) }
    put("disk") { o -> Inbound.Disk(o.obj("state")?.let(MacDisk::parse) ?: MacDisk()) }
    put("diskClean") { o ->
        Inbound.DiskClean(
            state = o.obj("state")?.let(MacDisk::parse),
            error = o.failure("The cleanup didn't start.")
        )
    }
    put("power") { o -> Inbound.Power(o.obj("state")?.let(MacPower::parse) ?: MacPower()) }
    for (action in MacPower.Action.entries) {
        put(action.rawValue) { o ->
            Inbound.PowerSet(
                action = action,
                state = o.obj("state")?.let(MacPower::parse),
                error = o.failure(action.failure)
            )
        }
    }
}
