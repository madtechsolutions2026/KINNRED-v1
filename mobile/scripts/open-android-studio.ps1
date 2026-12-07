$ErrorActionPreference = 'Stop'
$mobileRoot = Split-Path -Parent $PSScriptRoot
$studioRoot = 'C:/Program Files/Android/Android Studio'
$env:JAVA_HOME = Join-Path $studioRoot 'jbr'
$env:STUDIO_JDK = $env:JAVA_HOME
$env:ANDROID_HOME = 'D:/Android/Sdk'
$env:GRADLE_USER_HOME = 'D:/Android/gradle-cache'
$env:STUDIO_PROPERTIES = 'D:/Android/kindred-studio.properties'
if (!(Test-Path (Join-Path $mobileRoot 'android/settings.gradle'))) {
    throw 'Generate the Android project first: npx expo prebuild --platform android --no-install'
}
Start-Process -FilePath (Join-Path $studioRoot 'bin/studio64.exe') -ArgumentList (Join-Path $mobileRoot 'android')
