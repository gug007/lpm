package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.config.SshCheckStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** An SSH project's server, tried before the project is added. */
@Module
@InstallIn(SingletonComponent::class)
object SshCheckModule {
    @Provides
    @IntoSet
    fun sshCheckStoreFactory(): SessionStore.Factory =
        SessionStore.Factory { session -> SshCheckStore(session) }
}
