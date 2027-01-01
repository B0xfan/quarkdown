plugins {
    id("quarkdown.multiplatform")
}

kotlin {
    sourceSets {
        commonMain.dependencies {
            implementation(project(":quarkdown-core"))
            implementation(project(":quarkdown-stdlib"))
            implementation(project(":quarkdown-html"))
        }
    }
}
