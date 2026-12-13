package com.alfanews.telugu.models

enum class Language(val code: String, val nativeLabel: String) {
    TELUGU("te", "తెలుగు"),
    HINDI("hi", "हिन्दी"),
    PUNJABI("pa", "ਪੰਜਾਬੀ"),
    GUJARATI("gu", "ગુજરાતી"),
    ENGLISH("en", "English"),
    TAMIL("ta", "தமிழ்"),
    KANNADA("kn", "ಕನ್ನಡ"),
    MALAYALAM("ml", "മലയാളം"),
    MARATHI("mr", "मराठी"),
    BENGALI("bn", "বাংলা"),
    ODIA("or", "ଓଡ଼ିଆ"),
    ASSAMESE("as", "অসমীয়া"),
    URDU("ur", "اردو");

    val displayName: String get() = nativeLabel

    /** Urdu uses Right-to-Left (RTL) script direction */
    val isRtl: Boolean get() = this == URDU

    companion object {
        fun fromCode(code: String?): Language {
            val clean = code?.trim()?.lowercase() ?: return TELUGU
            return entries.firstOrNull { it.code == clean || it.name.equals(clean, ignoreCase = true) } ?: TELUGU
        }
    }
}
