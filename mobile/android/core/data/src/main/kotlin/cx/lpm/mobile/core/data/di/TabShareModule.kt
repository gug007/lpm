package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.tabshare.TabShareStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet
import java.time.Clock

/** The tabs the Mac shares with other people. */
@Module
@InstallIn(SingletonComponent::class)
object TabShareModule {
    @Provides
    @IntoSet
    fun tabShareStoreFactory(clock: Clock): SessionStore.Factory =
        SessionStore.Factory { session -> TabShareStore(session, clock) }
}
