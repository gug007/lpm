package cx.lpm.mobile.feature.terminal.di

import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.feature.terminal.composer.AndroidComposerMedia
import cx.lpm.mobile.feature.terminal.composer.AskAnswerStore
import cx.lpm.mobile.feature.terminal.composer.ComposerSessions
import cx.lpm.mobile.feature.terminal.composer.composerDictationOwner
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet
import javax.inject.Provider
import kotlinx.coroutines.Dispatchers

@Module
@InstallIn(SingletonComponent::class)
object TerminalModule {
    @Provides
    @IntoSet
    fun composerSessionsFactory(
        media: AndroidComposerMedia,
        device: ThisDevice,
        dictation: Provider<DictationStore>
    ): SessionStore.Factory = SessionStore.Factory { session ->
        ComposerSessions(
            session,
            media,
            Dispatchers.IO,
            device.noun,
            onClosed = { dictation.get().abandon(composerDictationOwner(it)) }
        )
    }

    @Provides
    @IntoSet
    fun historyStoreFactory(): SessionStore.Factory = SessionStore.Factory(::HistoryStore)

    @Provides
    @IntoSet
    fun askAnswerStoreFactory(): SessionStore.Factory = SessionStore.Factory { AskAnswerStore() }
}
