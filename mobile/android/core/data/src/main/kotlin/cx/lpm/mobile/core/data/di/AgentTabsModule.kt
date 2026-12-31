package cx.lpm.mobile.core.data.di

import android.content.Context
import cx.lpm.mobile.core.data.agents.AgentProblemStore
import cx.lpm.mobile.core.data.conversation.AskedStepStore
import cx.lpm.mobile.core.data.conversation.ChatCommandsStore
import cx.lpm.mobile.core.data.conversation.ChatModelStore
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.StopAgentStore
import cx.lpm.mobile.core.data.conversation.TakeBackStore
import cx.lpm.mobile.core.data.conversation.UndoTurnStore
import cx.lpm.mobile.core.data.mac.AgentTabSnapshots
import cx.lpm.mobile.core.data.mac.LastAnswers
import cx.lpm.mobile.core.data.projects.AgentRepliesStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.AgentTabsStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet
import java.io.File
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers

/** An agent's tab: its conversation, and what's kept of it for when the Mac is away. */
@Module
@InstallIn(SingletonComponent::class)
object AgentTabsModule {
    @Provides
    @Singleton
    fun lastAnswers(@ApplicationContext context: Context): LastAnswers =
        LastAnswers(File(context.cacheDir, "agent-answers.json"))

    @Provides
    @Singleton
    fun agentTabSnapshots(
        @ApplicationContext context: Context,
        answers: LastAnswers,
        @ApplicationScope scope: CoroutineScope
    ): AgentTabSnapshots =
        AgentTabSnapshots(File(context.cacheDir, "agent-tabs"), answers, scope, Dispatchers.IO)

    @Provides
    @IntoSet
    fun agentTabsStoreFactory(): SessionStore.Factory = SessionStore.Factory(::AgentTabsStore)

    @Provides
    @IntoSet
    fun agentRepliesStoreFactory(): SessionStore.Factory = SessionStore.Factory(::AgentRepliesStore)

    @Provides
    @IntoSet
    fun conversationStoreFactory(): SessionStore.Factory = SessionStore.Factory(::ConversationStore)

    @Provides
    @IntoSet
    fun chatModelStoreFactory(): SessionStore.Factory = SessionStore.Factory(::ChatModelStore)

    @Provides
    @IntoSet
    fun chatCommandsStoreFactory(): SessionStore.Factory = SessionStore.Factory(::ChatCommandsStore)

    @Provides
    @IntoSet
    fun undoTurnStoreFactory(): SessionStore.Factory = SessionStore.Factory(::UndoTurnStore)

    @Provides
    @IntoSet
    fun agentProblemStoreFactory(): SessionStore.Factory = SessionStore.Factory(::AgentProblemStore)

    @Provides
    @IntoSet
    fun stopAgentStoreFactory(): SessionStore.Factory = SessionStore.Factory(::StopAgentStore)

    @Provides
    @IntoSet
    fun takeBackStoreFactory(): SessionStore.Factory = SessionStore.Factory(::TakeBackStore)

    @Provides
    @IntoSet
    fun askedStepStoreFactory(): SessionStore.Factory = SessionStore.Factory { AskedStepStore() }
}
