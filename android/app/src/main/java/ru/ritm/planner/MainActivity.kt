package ru.ritm.planner

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Ритм for Android tablets: a WebView around the same Go server that runs on Windows and macOS.
 * The server binary is shipped as libritm.so (see android/README in the workflow) and started from the native library folder.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var status: TextView
    private var server: Process? = null
    private var rootView: FrameLayout? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var micRequest: PermissionRequest? = null
    private val base = "http://127.0.0.1:17321/"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = FrameLayout(this)
        rootView = root
        root.fitsSystemWindows = true // the page sits between the status and navigation bars
        root.setBackgroundColor(Color.parseColor("#FAF8F5"))
        web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        status = TextView(this).apply {
            text = "Запускаю «Ритм»…"
            textSize = 18f
            setTextColor(Color.parseColor("#49654F"))
            gravity = android.view.Gravity.CENTER
        }
        root.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        root.addView(status, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(root)
        web.visibility = View.INVISIBLE

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
            builtInZoomControls = false
            allowFileAccess = false
        }
        web.addJavascriptInterface(Bridge(), "RitmAndroid")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.host == "127.0.0.1" || u.host == "localhost") return false
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) { }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false)
                } else {
                    requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), 1)
                    callback.invoke(origin, false, false)
                }
            }
            override fun onPermissionRequest(request: PermissionRequest) {
                val origin = request.origin
                // Only the local Ritm page and an audio-only explicit request.
                if (origin.scheme != "http" || origin.host != "127.0.0.1" ||
                    origin.port != 17321 || request.resources.size != 1 ||
                    request.resources[0] != PermissionRequest.RESOURCE_AUDIO_CAPTURE) {
                    request.deny()
                    return
                }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    micRequest?.deny()
                    micRequest = request
                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 12)
                }
            }
            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                if (micRequest === request) micRequest = null
            }
            override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = cb
                return try {
                    startActivityForResult(params.createIntent(), 7); true
                } catch (_: Exception) { fileCallback = null; false }
            }
        }
        // backups are saved by the page through blob/data links — hand them to the system downloader
        web.setDownloadListener { url, _, disposition, mime, _ ->
            Toast.makeText(this, "Файлы сохраняются из раздела «Данные» в настройках", Toast.LENGTH_SHORT).show()
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: Exception) { }
        }
        startServer()
    }

    private fun startServer() {
        thread {
            try {
                val bin = File(applicationInfo.nativeLibraryDir, "libritm.so")
                val data = File(filesDir, "data").apply { mkdirs() }
                val pb = ProcessBuilder(bin.absolutePath, "--server")
                pb.environment()["RITM_ANDROID"] = "1"
                pb.environment()["RITM_DATA"] = data.absolutePath
                pb.environment()["HOME"] = filesDir.absolutePath
                pb.environment()["TMPDIR"] = cacheDir.absolutePath
                pb.redirectErrorStream(true)
                pb.redirectOutput(File(data, "server-out.log"))
                server = pb.start()
                var ok = false
                for (i in 0 until 100) { // up to ~20 s
                    if (ping()) { ok = true; break }
                    Thread.sleep(200)
                }
                runOnUiThread {
                    if (ok) {
                        status.visibility = View.GONE
                        web.visibility = View.VISIBLE
                        web.loadUrl(base)
                    } else {
                        status.text = "Не удалось запустить «Ритм».\nЖурнал: ${data.absolutePath}/server-out.log"
                    }
                }
            } catch (e: Exception) {
                runOnUiThread { status.text = "Не удалось запустить «Ритм»: ${e.message}" }
            }
        }
    }

    private fun ping(): Boolean = try {
        val c = URL(base + "api/ping").openConnection() as HttpURLConnection
        c.connectTimeout = 500; c.readTimeout = 800
        c.responseCode == 200 && c.inputStream.bufferedReader().readText().contains("\"ritm\"")
    } catch (_: Exception) { false }

    override fun onPause() {
        super.onPause()
        // the page sends changes to the server within a second; give it a chance to finish
        web.evaluateJavascript("window.dispatchEvent(new Event('blur'))", null)
    }

    override fun onBackPressed() {
        // first let the page close a dialog / menu / panel; if it has nothing to close, send the app to the background
        web.evaluateJavascript("(function(){try{return !!(window.__ritmBack&&window.__ritmBack())}catch(e){return false}})()") { r ->
            if (r != "true") moveTaskToBack(true)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != 12) return
        val r = micRequest ?: return
        micRequest = null
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        } else {
            r.deny()
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == 7) {
            fileCallback?.onReceiveValue(android.webkit.WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCallback = null
        } else super.onActivityResult(requestCode, resultCode, data)
    }

    override fun onDestroy() {
        micRequest?.deny()
        micRequest = null
        super.onDestroy()
        if (isFinishing) {
            // ask the server to save and quit; it also stops by itself if killed with the app
            thread {
                try {
                    val c = URL(base + "api/quit").openConnection() as HttpURLConnection
                    c.requestMethod = "POST"; c.connectTimeout = 500; c.readTimeout = 800
                    c.responseCode
                } catch (_: Exception) { }
                server?.destroy()
            }
        }
    }

    inner class Bridge {
        /** Paints the system bars in the page colour; [css] is a CSS colour like rgb(10, 16, 32). */
        @JavascriptInterface
        fun setBars(css: String, lightBackground: Boolean) {
            val m = Regex("[\\d.]+").findAll(css).map { it.value.toDouble().toInt() }.toList()
            if (m.size < 3) return
            val c = Color.rgb(m[0], m[1], m[2])
            runOnUiThread {
                rootView?.setBackgroundColor(c)
                window.statusBarColor = c
                window.navigationBarColor = c
                var f = window.decorView.systemUiVisibility
                f = if (lightBackground) f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR else f and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()
                if (android.os.Build.VERSION.SDK_INT >= 26) {
                    f = if (lightBackground) f or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else f and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
                }
                window.decorView.systemUiVisibility = f
            }
        }

        /** Saves a text file into the public Downloads folder; returns a message for the toast. */
        @JavascriptInterface
        fun saveFile(name: String, text: String, mime: String): String {
            val safe = name.replace(Regex("[\\\\/:*?\"<>|]"), "_")
            return try {
                if (android.os.Build.VERSION.SDK_INT >= 29) {
                    val v = android.content.ContentValues().apply {
                        put(android.provider.MediaStore.Downloads.DISPLAY_NAME, safe)
                        put(android.provider.MediaStore.Downloads.MIME_TYPE, if (mime.isBlank()) "text/plain" else mime)
                        put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS)
                    }
                    val u = contentResolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v)!!
                    contentResolver.openOutputStream(u)!!.use { it.write(text.toByteArray()) }
                } else {
                    val dir = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS)!!.apply { mkdirs() }
                    File(dir, safe).writeText(text)
                }
                "Сохранено в «Загрузки»: $safe"
            } catch (e: Exception) { "Не удалось сохранить файл" }
        }

        /** Called by the page after the server has downloaded the new .apk. */
        @JavascriptInterface
        fun installApk() {
            runOnUiThread {
                try {
                    val f = File(filesDir, "data/update.apk")
                    val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
                    startActivity(Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(uri, "application/vnd.android.package-archive")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                    })
                } catch (e: Exception) {
                    Toast.makeText(this@MainActivity, "Не удалось открыть установщик: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}
