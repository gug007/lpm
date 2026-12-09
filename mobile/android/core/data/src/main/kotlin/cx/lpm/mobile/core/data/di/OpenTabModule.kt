package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.push.NotificationOpens
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.OpenTabStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** A tab the computer sends here with Open on <phone>. */
@Module
@InstallIn(SingletonComponent::class)
object OpenTabModule {
    @Provides
    @IntoSet
    fun openTabStoreFactory(opens: NotificationOpens): SessionStore.Factory =
        SessionStore.Factory { OpenTabStore(it, opens) }
}
