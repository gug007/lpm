package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** Prompts held on the Mac for a tab's agent to finish. */
@Module
@InstallIn(SingletonComponent::class)
object QueuedModule {
    @Provides
    @IntoSet
    fun queuedPromptsStoreFactory(): SessionStore.Factory =
        SessionStore.Factory(::QueuedPromptsStore)
}
