package cx.lpm.mobile.core.data.di

import android.content.Context
import cx.lpm.mobile.core.data.outbox.KeptPromptsStore
import cx.lpm.mobile.core.data.outbox.PromptOutbox
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet
import java.io.File
import java.time.Clock
import javax.inject.Singleton

/** Prompts held on the Mac for a tab's agent to finish, and on the phone for the Mac. */
@Module
@InstallIn(SingletonComponent::class)
object QueuedModule {
    @Provides
    @IntoSet
    fun queuedPromptsStoreFactory(): SessionStore.Factory =
        SessionStore.Factory(::QueuedPromptsStore)

    @Provides
    @Singleton
    fun promptOutbox(@ApplicationContext context: Context, clock: Clock): PromptOutbox =
        PromptOutbox(File(context.filesDir, "waiting-prompts.json"), clock::millis)

    @Provides
    @IntoSet
    fun keptPromptsStoreFactory(outbox: PromptOutbox): SessionStore.Factory =
        SessionStore.Factory { KeptPromptsStore(it, outbox) }
}
