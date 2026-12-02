# Android APK – "מסע הספרים"

Builds the Journey of the Books game as a signed Android APK (package
`org.youthdevelopment.seforim`, Android 7.0+). The app is a full-screen WebView that
serves the game from `assets/www` on `https://appassets.androidplatform.net`.

The build does not need the Android SDK. It uses:

| Step | Tool | Source |
| --- | --- | --- |
| Compile `MainActivity` | `javac` (JDK 17+) against `android-all` | Maven Central `org.robolectric:android-all:14-robolectric-10818077` |
| Dex | `dx` | Maven Central `com.jakewharton.android.repackaged:dalvik-dx:16.0.1` |
| Manifest, resources, icon, zip | `tools/build_apk.py` | PyPI `pyaxml`, `pillow` |
| Sign (v2) | `tools/Sign.java` | Maven Central `com.android.tools.build:apksig:2.3.0` |

## Build

```bash
export APK_WORK=/tmp/apk && mkdir -p $APK_WORK/dl && cd $APK_WORK/dl
M=https://repo1.maven.org/maven2
curl -LO $M/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
curl -LO $M/com/jakewharton/android/repackaged/dalvik-dx/16.0.1/dalvik-dx-16.0.1.jar
curl -LO $M/com/android/tools/build/apksig/2.3.0/apksig-2.3.0.jar
python3 -m venv venv && venv/bin/pip install pyaxml pillow

# from the repository root:
npx vite build --config android-apk/vite.config.mjs          # -> $APK_WORK/www
javac -source 8 -target 8 -cp $APK_WORK/dl/android-all-*.jar -d $APK_WORK/classes \
  android-apk/src/org/youthdevelopment/seforim/MainActivity.java
java -cp $APK_WORK/dl/dalvik-dx-16.0.1.jar com.android.dx.command.Main --dex \
  --min-sdk-version=24 --output=$APK_WORK/classes.dex $APK_WORK/classes
$APK_WORK/dl/venv/bin/python android-apk/tools/build_apk.py $APK_WORK  # -> unsigned.apk
javac -cp $APK_WORK/dl/apksig-2.3.0.jar -d $APK_WORK/signer android-apk/tools/Sign.java
java --add-exports java.base/sun.security.x509=ALL-UNNAMED \
  -cp $APK_WORK/dl/apksig-2.3.0.jar:$APK_WORK/signer \
  Sign $APK_WORK/unsigned.apk $APK_WORK/seforim-journey.apk <keystore.p12> seforim <password>
```

Before each release, raise `android:versionCode` (and `versionName`) in `tools/build_apk.py`.

**Keep the signing key safe.** Updates to an installed app must be signed with the same
keystore. Never commit the keystore or its password.

Recorded intro narration goes in `android-apk/web/public/intro/` as
`intro_he_01.mp3` … `intro_he_08.mp3` and `intro_en_01.mp3` … `intro_en_08.mp3`.

## Test build (all chapters open)

Set `VITE_TEST_BUILD=1` for the vite build (web app `pwa/vite.config.mjs` or `android-apk/vite.config.mjs`):
no licence needed, every chapter and hero unlocked, a "test build" badge on screen, and progress saved
under a separate key. For the APK also set `APK_PACKAGE=org.youthdevelopment.seforim.test` and
`APK_LABEL="מסע הספרים (בדיקות)"` when running `build_apk.py`, so it installs next to the real app.
