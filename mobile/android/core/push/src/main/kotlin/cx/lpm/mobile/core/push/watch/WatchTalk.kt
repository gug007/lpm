package cx.lpm.mobile.core.push.watch

import android.content.Context
import cx.lpm.mobile.core.data.talk.TalkPlanned
import cx.lpm.mobile.core.data.talk.TalkRan
import cx.lpm.mobile.core.data.talk.TalkRequests
import cx.lpm.mobile.core.demo.DemoServer
import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.core.push.R
import cx.lpm.mobile.core.watch.WatchAnswer
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.core.watch.WatchPick
import cx.lpm.mobile.core.watch.WatchPlan
import cx.lpm.mobile.core.watch.WatchReply
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Talk for lpm Link on the watch (iOS `WatchTalk`): the sentence goes to the Mac the phone
 * works with and the plan comes back in rows, or a question its answer. A project or agent the sentence didn't
 * name can be chosen on the watch; approving runs exactly the plan the watch showed,
 * kept here by its id.
 */
@Singleton
class WatchTalk @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val requests: TalkRequests
) {
    private data class Kept(
        val id: String,
        val plan: TalkPlan,
        val serverId: String?,
        val wording: WatchTalkWording,
        val candidates: List<String>
    )

    private var kept: Kept? = null

    suspend fun plan(text: String): WatchReply {
        val sentence = text.trimmingWhitespace()
        if (sentence.isEmpty()) return failed(R.string.watch_talk_say_it)
        val (reply, serverId) = when (val planned = requests.plan(sentence)) {
            is TalkPlanned.Reply -> planned.reply to planned.serverId
            TalkPlanned.NoMac -> return failed(R.string.watch_talk_no_mac)
            TalkPlanned.NoAnswer -> return failed(R.string.watch_talk_no_answer)
            is TalkPlanned.Unreachable -> return failed(R.string.watch_unreachable, planned.macName)
            is TalkPlanned.TooOld -> return failed(R.string.watch_talk_update_mac, planned.macName)
        }
        reply.answer?.let { return WatchReply(answer = WatchAnswer(it.title, it.lines)) }
        val plan = reply.plan ?: return if (reply.unsupported) {
            failed(R.string.watch_talk_update_your_mac)
        } else {
            WatchReply.failed(reply.error)
        }
        val wording = WatchTalkWording(requests.projects, requests.agents, reply.tabs)
        val made = Kept(UUID.randomUUID().toString(), plan, serverId, wording, reply.candidates)
        kept = made
        return WatchReply(plan = shown(made))
    }

    fun pick(id: String, option: String): WatchReply {
        val made = kept?.takeIf { it.id == id } ?: return failed(R.string.watch_talk_gone)
        val picked = picked(made.plan, option, made.wording, lacking(made))
            ?: return failed(R.string.watch_talk_choice_gone)
        val next = made.copy(plan = picked)
        kept = next
        return WatchReply(plan = shown(next))
    }

    suspend fun run(id: String): WatchReply {
        val made = kept?.takeIf { it.id == id } ?: return failed(R.string.watch_talk_gone)
        if (!made.plan.canRun) return failed(R.string.watch_talk_finish_on_phone)
        val plan = made.plan.copy(prompt = made.plan.prompt.trimmingWhitespace())
        return when (val ran = requests.run(plan, made.serverId)) {
            TalkRan.Started -> {
                kept = null
                WatchReply()
            }

            is TalkRan.Refused -> WatchReply.failed(ran.error)

            TalkRan.UnknownMac -> failed(R.string.answer_unknown_mac)

            is TalkRan.Unreachable -> failed(R.string.watch_unreachable, ran.macName)
        }
    }

    private fun shown(made: Kept): WatchPlan {
        val plan = made.plan
        return WatchPlan(
            id = made.id,
            title = plan.stepCount,
            icon = made.wording.icon(plan),
            steps = made.wording.steps(plan, System.currentTimeMillis()),
            prompt = plan.prompt,
            footnote = made.wording.footnote(plan),
            canRun = plan.canRun,
            button = if (plan.later) "Schedule" else "Approve",
            pick = lacking(made),
            demo = made.serverId == DemoServer.SERVER_ID
        )
    }

    private fun lacking(made: Kept): WatchPick? = pick(made.plan, made.wording, made.candidates)

    private fun failed(message: Int, vararg args: String) =
        WatchReply.failed(context.getString(message, *args))

    internal companion object {
        /**
         * What the plan lacks that the watch can fill: a new agent's project (the ones
         * the sentence could mean, then the rest), or a message's agent.
         */
        fun pick(plan: TalkPlan, wording: WatchTalkWording, candidates: List<String>): WatchPick? =
            when {
                plan.kind == TalkKind.Agent && plan.project.isEmpty() -> {
                    val names = (candidates + wording.projects.map { it.name }).distinct()
                    val options = names.map { WatchOption(it, wording.projectTitle(it)) }
                    options.takeIf { it.isNotEmpty() }?.let { WatchPick("Project", it) }
                }

                plan.kind == TalkKind.Send && wording.tabs.none { it.key == plan.tab } -> {
                    val options = wording.tabs.map { WatchOption(it.key, wording.tabTitle(it.key)) }
                    options.takeIf { it.isNotEmpty() }?.let { WatchPick("Agent", it) }
                }

                else -> null
            }

        /** The plan with `option` filling what it lacks; a tab brings its project and agent. */
        fun picked(
            plan: TalkPlan,
            option: String,
            wording: WatchTalkWording,
            pick: WatchPick?
        ): TalkPlan? {
            if (pick == null || pick.options.none { it.id == option }) return null
            if (plan.kind == TalkKind.Agent) return plan.copy(project = option)
            val tab = wording.tabs.firstOrNull { it.key == option } ?: return null
            return plan.copy(tab = tab.key, project = tab.project, agent = tab.agent)
        }
    }
}
