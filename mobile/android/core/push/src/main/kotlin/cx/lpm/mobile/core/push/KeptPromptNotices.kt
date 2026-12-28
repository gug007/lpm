package cx.lpm.mobile.core.push

import android.content.Context
import cx.lpm.mobile.core.data.outbox.KeptPromptsSender
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.ConversationAgentsTray
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

/**
 * How a prompt that waited for its Mac went, where its tab may be off screen (iOS
 * `AppModel.announce(_:failure:)` for a kept prompt). A tap opens the tab.
 */
@Singleton
class KeptPromptNotices @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val session: MacSession
) {
    fun show(news: KeptPromptsSender.News) {
        val prompt = news.prompt
        val text = ConversationAgentsTray.typed(prompt.text)
        val project = session.store<ProjectsStore>().state.value.projectLabel(prompt.project)
        val title = if (news.failure == null) R.string.prompt_sent else R.string.prompt_not_sent
        val tag = "prompt-${prompt.id}"
        context.notifyIfAllowed(tag, NOTIFICATION_ID) {
            context.macNotification(
                news.serverId,
                target = "terminal",
                title = context.getString(title, project),
                body = listOfNotNull(news.failure, text.take(PREVIEW)).joinToString("\n"),
                channel = PROMPTS_CHANNEL,
                tag = tag,
                quiet = false,
                project = prompt.project,
                terminalId = prompt.terminal
            ).build()
        }
    }

    private companion object {
        const val NOTIFICATION_ID = 4
        const val PREVIEW = 200
    }
}
