# Flutter wrapper & embedding
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }

# Firebase & Google Sign-In
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class io.flutter.plugins.firebase.** { *; }
-keep class androidx.browser.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# Flutter deferred components (optional Play Core classes)
-dontwarn com.google.android.play.core.**

# Image & Video Compression plugins
-keep class com.fluttercandies.** { *; }
-keep class com.otaliastudios.** { *; }
-keep class com.example.video_compress.** { *; }
-dontwarn com.otaliastudios.**
