package com.lakkimarket.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.core.view.WindowCompat
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.OAuthProvider
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The server sends chat notifications to this channel ID. High
        // importance makes them pop up on screen with sound.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getSystemService(NotificationManager::class.java)?.createNotificationChannel(
                NotificationChannel(
                    "messages",
                    "Messages",
                    NotificationManager.IMPORTANCE_HIGH,
                ),
            )
        }
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            "com.lakkimarket.app/system_bars",
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "setSystemBars" -> {
                    val statusBarColor = (call.argument<Number>("statusBarColor"))?.toInt()
                    val navBarColor = (call.argument<Number>("navBarColor"))?.toInt()
                    val lightStatusIcons = call.argument<Boolean>("lightStatusIcons") ?: false
                    val lightNavIcons = call.argument<Boolean>("lightNavIcons") ?: false

                    runOnUiThread {
                        val w = window
                        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                        @Suppress("DEPRECATION")
                        if (statusBarColor != null) {
                            w.statusBarColor = statusBarColor
                        }
                        @Suppress("DEPRECATION")
                        if (navBarColor != null) {
                            w.navigationBarColor = navBarColor
                        }
                        val controller = WindowCompat.getInsetsController(w, w.decorView)
                        // lightStatusIcons = true means white icons -> lightStatusBars = false
                        controller.isAppearanceLightStatusBars = !lightStatusIcons
                        controller.isAppearanceLightNavigationBars = !lightNavIcons
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            w.isNavigationBarContrastEnforced = false
                        }
                    }
                    result.success(null)
                }

                "signInWithFacebook" -> {
                    try {
                        val firebaseAuth = FirebaseAuth.getInstance()
                        val provider = OAuthProvider.newBuilder("facebook.com", firebaseAuth)
                            .setScopes(listOf("email", "public_profile"))
                            .build()
                        firebaseAuth
                            .startActivityForSignInWithProvider(this, provider)
                            .addOnSuccessListener { authResult ->
                                val u = authResult.user
                                if (u == null) {
                                    result.error("NO_USER", "Facebook Sign-In failed.", null)
                                } else {
                                    result.success(
                                        mapOf(
                                            "uid" to u.uid,
                                            "email" to (u.email ?: ""),
                                            "displayName" to u.displayName,
                                            "phoneNumber" to u.phoneNumber,
                                        ),
                                    )
                                }
                            }
                            .addOnFailureListener { e ->
                                result.error(
                                    "FB_AUTH_ERROR",
                                    e.localizedMessage ?: e.javaClass.simpleName,
                                    null,
                                )
                            }
                    } catch (e: Throwable) {
                        result.error(
                            "FB_NATIVE_ERROR",
                            "${e.javaClass.simpleName}: ${e.localizedMessage ?: "Unknown error"}",
                            null,
                        )
                    }
                }

                else -> result.notImplemented()
            }
        }
    }
}
