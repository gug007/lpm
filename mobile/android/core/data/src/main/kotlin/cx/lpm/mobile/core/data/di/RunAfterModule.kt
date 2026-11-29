package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.runafter.RunAfterStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** Actions waiting to run after something else. */
@Module
@InstallIn(SingletonComponent::class)
object RunAfterModule {
    @Provides
    @IntoSet
    fun runAfterStoreFactory(): SessionStore.Factory = SessionStore.Factory(::RunAfterStore)
}
