package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.projects.CopyWorkStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** Copies being set up, and merging one into its original. */
@Module
@InstallIn(SingletonComponent::class)
object CopyWorkModule {
    @Provides
    @IntoSet
    fun copyWorkStoreFactory(): SessionStore.Factory = SessionStore.Factory(::CopyWorkStore)
}
