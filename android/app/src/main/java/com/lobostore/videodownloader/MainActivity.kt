package com.lobostore.videodownloader

import android.app.Activity
import android.os.Bundle
import android.graphics.Color
import android.view.Gravity
import android.widget.*

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(7,8,18); window.navigationBarColor = Color.rgb(7,8,18)
        val root = LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; gravity=Gravity.CENTER; setPadding(28,32,28,32); setBackgroundColor(Color.rgb(7,8,18)) }
        root.addView(ImageView(this).apply { setImageResource(R.drawable.logo_lobo); adjustViewBounds=true; maxHeight=180; maxWidth=180 }, LinearLayout.LayoutParams(180,180))
        root.addView(TextView(this).apply { text="LOBO VIDEO DOWNLOADER"; textSize=24f; setTextColor(Color.WHITE); gravity=Gravity.CENTER })
        root.addView(TextView(this).apply { text="Consulta enlaces de contenido autorizado"; textSize=14f; setTextColor(Color.LTGRAY); gravity=Gravity.CENTER; setPadding(0,18,0,24) })
        val api = EditText(this).apply { hint="URL de la API (https://...)"; setSingleLine(); setTextColor(Color.WHITE); setHintTextColor(Color.GRAY); setText("https://example.invalid") }
        root.addView(api)
        val email = EditText(this).apply { hint="Correo electrónico"; setSingleLine(); setTextColor(Color.WHITE); setHintTextColor(Color.GRAY) }; root.addView(email)
        val password = EditText(this).apply { hint="Contraseña"; setSingleLine(); inputType=android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD; setTextColor(Color.WHITE); setHintTextColor(Color.GRAY) }; root.addView(password)
        root.addView(TextView(this).apply { text="La app móvil está preparada para conectar con el backend. Configura el endpoint HTTPS antes de publicar."; setTextColor(Color.LTGRAY); textSize=12f; setPadding(0,20,0,0) })
        setContentView(root)
    }
}
