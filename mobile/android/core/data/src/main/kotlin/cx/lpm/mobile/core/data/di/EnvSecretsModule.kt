package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.envsecrets.EnvSecretStore
import cx.lpm.mobile.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** A service's secrets in 1Password or the Keychain. */
@Module
@InstallIn(SingletonComponent::class)
object EnvSecretsModule {
    @Provides
    @IntoSet
    fun envSecretStoreFactory(): SessionStore.Factory = SessionStore.Factory(::EnvSecretStore)
}
