// O APK é o jogo de web/dist dentro de um WebView. `npm run package:android` compila os dois.

import groovy.json.JsonSlurper
import java.util.Properties

plugins {
    id("com.android.application")
}

val web = rootDir.resolve("../web")
val gameVersion = (JsonSlurper().parse(web.resolve("package.json")) as Map<*, *>)["version"] as String

// A chave de assinatura fica fora do repositório, que é público. O Android só atualiza o jogo com a mesma chave.
val signingFile = File(System.getenv("ROE_ANDROID_SIGNING") ?: "${System.getProperty("user.home")}/.config/rise-of-empires/android-signing.properties")
val signing = Properties().apply { if (signingFile.exists()) signingFile.inputStream().use(::load) }

android {
    namespace = "br.unitedgamers.riseofempires"
    compileSdk = 36

    defaultConfig {
        applicationId = "br.unitedgamers.riseofempires"
        minSdk = 26
        targetSdk = 36
        versionName = gameVersion
        versionCode = gameVersion.split(".").map(String::toInt).let { (major, minor, patch) -> major * 10_000 + minor * 100 + patch }
    }
    if (signingFile.exists()) {
        signingConfigs.create("release") {
            storeFile = signingFile.resolveSibling(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("password")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("password")
        }
    }
    buildTypes.getByName("release") {
        isMinifyEnabled = false
        signingConfig = signingConfigs.findByName("release")
    }
    sourceSets.getByName("main").assets.directories.add(layout.buildDirectory.dir("game").get().asFile.path)
    androidResources.noCompress += listOf("opus", "webm")
}

val game = tasks.register<Sync>("game") {
    from(web.resolve("dist")) { into("game") }
    from(rootDir.resolve("../CREDITS.md"))
    into(layout.buildDirectory.dir("game"))
    doFirst { check(web.resolve("dist/sim.wasm").exists()) { "Falta compilar o jogo: cd web && npm run build" } }
}
tasks.named("preBuild") { dependsOn(game) }
