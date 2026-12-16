package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.tellwhen.TellWhenStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** "Tell Me When It Finishes". */
@Module
@InstallIn(SingletonComponent::class)
object TellWhenModule {
    @Provides
    @IntoSet
    fun tellWhenStoreFactory(): SessionStore.Factory = SessionStore.Factory(::TellWhenStore)
}
