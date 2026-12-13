package com.alfanews.telugu.models

import java.util.Date
import java.util.HashMap
import com.google.firebase.firestore.FieldValue

/**
 * పోస్ట్ యొక్క నిష్పత్తిని (Aspect Ratio) నిర్వచిస్తుంది.
 */
enum class PostFormat(val ratio: String) {
    VERTICAL("9:16"),
    HORIZONTAL("16:9")
}

/**
 * 13 భారతీయ భాషలలో వార్తల ముఖ్యాంశాలను (Headlines) కలిగి ఉంటుంది.
 */
data class Headline(
    val telugu: String = "",
    val english: String = "",
    val local: String = "",
    val hi: String = "",
    val pa: String = "",
    val gu: String = "",
    val ta: String = "",
    val kn: String = "",
    val ml: String = "",
    val mr: String = "",
    val bn: String = "",
    val or: String = "",
    val `as`: String = "",
    val ur: String = ""
) {
    fun getForLanguage(language: Language): String {
        val anyFallback = local.ifBlank { telugu }.ifBlank { hi }.ifBlank { pa }.ifBlank { gu }
            .ifBlank { ta }.ifBlank { kn }.ifBlank { ml }.ifBlank { mr }
            .ifBlank { bn }.ifBlank { or }.ifBlank { `as` }.ifBlank { ur }.ifBlank { english }
        return when (language) {
            Language.TELUGU -> telugu.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.HINDI -> hi.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.PUNJABI -> pa.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.GUJARATI -> gu.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.TAMIL -> ta.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.KANNADA -> kn.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.MALAYALAM -> ml.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.MARATHI -> mr.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.BENGALI -> bn.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.ODIA -> or.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.ASSAMESE -> `as`.ifBlank { local }.ifBlank { bn }.ifBlank { english }.ifBlank { anyFallback }
            Language.URDU -> ur.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.ENGLISH -> english.ifBlank { local }.ifBlank { anyFallback }
        }
    }
}

/**
 * 13 భాషలలో వార్తల కంటెంట్‌ను కలిగి ఉంటుంది.
 */
data class Content(
    val telugu: String = "",
    val english: String = "",
    val local: String = "",
    val hi: String = "",
    val pa: String = "",
    val gu: String = "",
    val ta: String = "",
    val kn: String = "",
    val ml: String = "",
    val mr: String = "",
    val bn: String = "",
    val or: String = "",
    val `as`: String = "",
    val ur: String = ""
) {
    fun getForLanguage(language: Language): String {
        val anyFallback = local.ifBlank { telugu }.ifBlank { hi }.ifBlank { pa }.ifBlank { gu }
            .ifBlank { ta }.ifBlank { kn }.ifBlank { ml }.ifBlank { mr }
            .ifBlank { bn }.ifBlank { or }.ifBlank { `as` }.ifBlank { ur }.ifBlank { english }
        return when (language) {
            Language.TELUGU -> telugu.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.HINDI -> hi.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.PUNJABI -> pa.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.GUJARATI -> gu.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.TAMIL -> ta.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.KANNADA -> kn.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.MALAYALAM -> ml.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.MARATHI -> mr.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.BENGALI -> bn.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.ODIA -> or.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.ASSAMESE -> `as`.ifBlank { local }.ifBlank { bn }.ifBlank { english }.ifBlank { anyFallback }
            Language.URDU -> ur.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.ENGLISH -> english.ifBlank { local }.ifBlank { anyFallback }
        }
    }
}

/**
 * 13 భాషలలో పూర్తి వార్తను (250 పదాల సమగ్ర వార్త) కలిగి ఉంటుంది.
 */
data class FullStory(
    val telugu: String = "",
    val english: String = "",
    val local: String = "",
    val hi: String = "",
    val pa: String = "",
    val gu: String = "",
    val ta: String = "",
    val kn: String = "",
    val ml: String = "",
    val mr: String = "",
    val bn: String = "",
    val or: String = "",
    val `as`: String = "",
    val ur: String = ""
) {
    fun getForLanguage(language: Language): String {
        val anyFallback = local.ifBlank { telugu }.ifBlank { hi }.ifBlank { pa }.ifBlank { gu }
            .ifBlank { ta }.ifBlank { kn }.ifBlank { ml }.ifBlank { mr }
            .ifBlank { bn }.ifBlank { or }.ifBlank { `as` }.ifBlank { ur }.ifBlank { english }
        return when (language) {
            Language.TELUGU -> telugu.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.HINDI -> hi.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.PUNJABI -> pa.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.GUJARATI -> gu.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.TAMIL -> ta.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.KANNADA -> kn.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.MALAYALAM -> ml.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.MARATHI -> mr.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.BENGALI -> bn.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.ODIA -> or.ifBlank { local }.ifBlank { english }.ifBlank { anyFallback }
            Language.ASSAMESE -> `as`.ifBlank { local }.ifBlank { bn }.ifBlank { english }.ifBlank { anyFallback }
            Language.URDU -> ur.ifBlank { local }.ifBlank { hi }.ifBlank { english }.ifBlank { anyFallback }
            Language.ENGLISH -> english.ifBlank { local }.ifBlank { anyFallback }
        }
    }
}

/**
 * వార్తను నివేదించిన రిపోర్టర్ వివరాలు.
 */
data class Reporter(
    val id: String = "",
    val name: String = ""
)

/**
 * మీడియా రకాలను (చిత్రం లేదా వీడియో) నిర్వచిస్తుంది.
 */
enum class MediaType {
    IMAGE, VIDEO
}

/**
 * వార్తలో ప్రస్తావించిన వ్యక్తులు, సంస్థలు మరియు ప్రాంతాల వివరాలు.
 */
data class Entities(
    val people: List<String> = emptyList(),
    val organizations: List<String> = emptyList(),
    val locations: List<String> = emptyList()
)

/**
 * ఒక వార్తా పోస్ట్ యొక్క పూర్తి వివరాలను కలిగి ఉన్న డేటా క్లాస్.
 */
data class NewsPost(
    val id: String = "",
    val headline: Headline = Headline(),
    val content: Content = Content(),
    val fullStory: FullStory = FullStory(),
    val mediaUrl: String = "",
    val mediaType: MediaType = MediaType.IMAGE,
    val mediaUrls: List<String> = emptyList(),
    val mediaTypes: List<MediaType> = emptyList(),
    val youtubeUrl: String? = null,
    val thumbnailUrl: String? = null,
    val postFormat: PostFormat = PostFormat.VERTICAL,
    val reporter: Reporter = Reporter(),
    val location: String = "",
    val timestamp: Long = System.currentTimeMillis(),
    val categories: List<String> = emptyList(),
    val likes: Int = 0,
    val comments: Int = 0,
    val shares: Int = 0,
    val tags: List<String> = emptyList(),
    val entities: Entities = Entities(),
    val localAdUrl: String? = null,
    val localAdContact: String? = null,
    val originalUrl: String? = null,
    val affiliateUrl: String? = null,
    val verificationStatus: String = "UNVERIFIED",
    val verificationReason: String? = null,
    val type: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val approved: Boolean = false,
    val aiProcessed: Boolean = false,
    val isReporter: Boolean = false,
    val isCitizen: Boolean = false,
    val isGlobal: Boolean = false,
    val category: String? = null,
    val district: String? = null,
    val constituency: String? = null,
    val mandal: String? = null,
    val state: String? = null,
    val stateCode: String? = null,
    val language: String? = null,
    val status: String? = null,
    val notificationTitle: String? = null,
    val rejectionReason: String? = null,
    val error: String? = null,
    val isDuplicate: Boolean = false,
    val webOnly: Boolean = false,
    val isSpecialStory: Boolean = false,
    val isNationalBroadcast: Boolean = false,
    val broadcastGroupId: String? = null,
    val qualityScore: Double = 5.0,
    val originalReporterId: String? = null,

    // Survey & Poll fields
    val surveyQuestions: List<SurveyQuestion> = emptyList(),
    val isMultiPage: Boolean = false,
    val fakeVotesBase: Int = 11000,
    val surveyCreatedAt: Long = System.currentTimeMillis(),
    val votes: Map<String, Int> = emptyMap(),
    val realVotesCount: Int = 0,
    val expiryTimestamp: Long? = null
) {
    val isExpired: Boolean
        get() = System.currentTimeMillis() > (expiryTimestamp ?: (surveyCreatedAt + 7L * 24L * 60L * 60L * 1000L))
}

/**
 * సర్వే ఆప్షన్ వివరాలు.
 */
data class SurveyOption(
    val id: String = "",
    val text: String = "",
    val nextQuestionId: String? = null
)

/**
 * సర్వే ప్రశ్న వివరాలు.
 */
data class SurveyQuestion(
    val id: String = "",
    val questionText: String = "",
    val options: List<SurveyOption> = emptyList()
)

/**
 * వినియోగదారు సర్వే పోస్ట్ చేయగలరో లేదో సరిచూస్తుంది.
 */
fun User.canPostSurvey(): Boolean {
    if (this.role in listOf(UserRole.ADMIN, UserRole.EDITOR, UserRole.NEWS_DESK, UserRole.REGIONAL_INCHARGE)) return true
    if (this.role == UserRole.REPORTER) {
        val goldOrAboveBadges = listOf("gold", "platinum", "diamond", "crown", "senior")
        return this.badges.any { badge ->
            val lower = badge.lowercase()
            goldOrAboveBadges.any { lower.contains(it) }
        }
    }
    return false
}

fun mapMapToNewsPost(id: String, data: Map<String, Any?>, language: Language = Language.TELUGU): NewsPost {
    val headlineMap = data["headline"] as? Map<*, *>
    val headline = Headline(
        telugu = headlineMap?.get("telugu")?.toString() ?: (if (headlineMap == null) data["headline"]?.toString() else null) ?: "",
        english = headlineMap?.get("english")?.toString() ?: "",
        local = headlineMap?.get("local")?.toString() ?: "",
        hi = headlineMap?.get("hi")?.toString() ?: "",
        pa = headlineMap?.get("pa")?.toString() ?: "",
        gu = headlineMap?.get("gu")?.toString() ?: ""
    )
    val contentMap = data["content"] as? Map<*, *>
    var rawTeluguContent = contentMap?.get("telugu")?.toString() ?: (if (contentMap == null) data["content"]?.toString() else null) ?: ""
    val englishContent = contentMap?.get("english")?.toString() ?: ""
    val localContent = contentMap?.get("local")?.toString() ?: ""
    val hiContent = contentMap?.get("hi")?.toString() ?: ""
    val paContent = contentMap?.get("pa")?.toString() ?: ""
    val guContent = contentMap?.get("gu")?.toString() ?: ""

    val fullStoryMap = data["fullStory"] as? Map<*, *>
    val fullStoryTelugu = fullStoryMap?.get("telugu")?.toString() ?: (if (fullStoryMap == null) data["fullStory"]?.toString() else null) ?: rawTeluguContent
    val fullStoryEnglish = fullStoryMap?.get("english")?.toString() ?: englishContent
    val fullStoryLocal = fullStoryMap?.get("local")?.toString() ?: localContent
    val fullStoryHi = fullStoryMap?.get("hi")?.toString() ?: hiContent
    val fullStoryPa = fullStoryMap?.get("pa")?.toString() ?: paContent
    val fullStoryGu = fullStoryMap?.get("gu")?.toString() ?: guContent

    // 🛡️ Guard: If rawTeluguContent accidentally contains English text, recover from fullStoryTelugu first paragraph
    if (fullStoryTelugu.isNotBlank()) {
        val engCount = rawTeluguContent.count { it in 'a'..'z' || it in 'A'..'Z' }
        val telCount = rawTeluguContent.count { it in '\u0C00'..'\u0C7F' }
        if (engCount > 25 && engCount > telCount * 2) {
            val firstPara = fullStoryTelugu.split("\n\n").firstOrNull { it.isNotBlank() }?.trim()
            if (!firstPara.isNullOrBlank()) {
                rawTeluguContent = firstPara
            }
        }
    }

    val content = Content(
        telugu = rawTeluguContent,
        english = englishContent,
        local = localContent,
        hi = hiContent,
        pa = paContent,
        gu = guContent
    )
    val fullStory = FullStory(
        telugu = fullStoryTelugu,
        english = fullStoryEnglish,
        local = fullStoryLocal,
        hi = fullStoryHi,
        pa = fullStoryPa,
        gu = fullStoryGu
    )
    val mediaUrl = data["mediaUrl"]?.toString() ?: ""
    val mediaType = if (data["mediaType"]?.toString() == "VIDEO") MediaType.VIDEO else MediaType.IMAGE
    val youtubeUrl = data["youtubeUrl"]?.toString()
    val thumbnailUrl = data["thumbnailUrl"]?.toString()
    val postFormat = if (data["postFormat"]?.toString() == "16:9") PostFormat.HORIZONTAL else PostFormat.VERTICAL
    
    val reporterMap = data["reporter"] as? Map<*, *>
    val originalReporterId = data["originalReporterId"]?.toString()
    val reporterIdFallback = data["reporterId"]?.toString()
        ?: (data["reporter"] as? String)
        ?: data["userId"]?.toString()
    val finalReporterId = reporterMap?.get("id")?.toString()?.takeIf { it.isNotBlank() }
        ?: originalReporterId?.takeIf { it.isNotBlank() }
        ?: reporterIdFallback?.takeIf { it.isNotBlank() }
        ?: ""
    val reporter = Reporter(
        id = finalReporterId,
        name = reporterMap?.get("name")?.toString() ?: ""
    )
    val location = data["location"]?.toString() ?: ""
    
    val rawTimestamp = data["timestamp"]
    val postTimestamp = when {
        rawTimestamp is Number -> rawTimestamp.toLong()
        rawTimestamp != null && (rawTimestamp::class.java.simpleName == "Timestamp" || rawTimestamp.javaClass.name.contains("Timestamp")) -> {
            try {
                val toDateMethod = rawTimestamp.javaClass.getMethod("toDate")
                val date = toDateMethod.invoke(rawTimestamp) as java.util.Date
                date.time
            } catch (e: Exception) {
                System.currentTimeMillis()
            }
        }
        rawTimestamp is java.util.Date -> rawTimestamp.time
        else -> {
            val fallback = data["createdAt"] ?: data["publishedAt"]
            when {
                fallback is Number -> fallback.toLong()
                fallback != null && (fallback::class.java.simpleName == "Timestamp" || fallback.javaClass.name.contains("Timestamp")) -> {
                    try {
                        val toDateMethod = fallback.javaClass.getMethod("toDate")
                        val date = toDateMethod.invoke(fallback) as java.util.Date
                        date.time
                    } catch (e: Exception) {
                        System.currentTimeMillis()
                    }
                }
                fallback is java.util.Date -> fallback.time
                else -> System.currentTimeMillis()
            }
        }
    }

    val type = data["type"]?.toString()
    val categories = (data["categories"] as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
    val likes = (data["likes"] as? Number)?.toInt() ?: 0
    val comments = (data["comments"] as? Number)?.toInt() ?: 0
    val shares = (data["shares"] as? Number)?.toInt() ?: 0
    val tags = (data["tags"] as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
    val entitiesMap = data["entities"] as? Map<*, *>
    val entities = Entities(
        people = (entitiesMap?.get("people") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList(),
        organizations = (entitiesMap?.get("organizations") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList(),
        locations = (entitiesMap?.get("locations") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
    )
    val localAdUrl = data["localAdUrl"]?.toString()
    val localAdContact = data["localAdContact"]?.toString()
    val originalUrl = data["originalUrl"]?.toString()
    val affiliateUrl = data["affiliateUrl"]?.toString()
    
    val verificationStatus = data["verificationStatus"]?.toString() ?: "UNVERIFIED"
    val verificationReason = data["verificationReason"]?.toString()
    
    val approved = data["approved"] as? Boolean ?: false
    val aiProcessed = data["aiProcessed"] as? Boolean ?: false
    val isGlobal = data["isGlobal"] as? Boolean ?: false
    val isCitizen = (data["isCitizen"] as? Boolean) == true || reporter.name == "సిటిజెన్ పోస్ట్" || reporter.name == "అజ్ఞాత పౌరుడు"
    val isReporter = if (isCitizen) false else (data["isReporter"] as? Boolean ?: (data["processingType"]?.toString() == "REPORTER_SUBMISSION"))
    
    // Parse survey fields
    val rawQuestions = data["surveyQuestions"] as? List<*>
    val surveyQuestions = rawQuestions?.mapNotNull { qObj ->
        val qMap = qObj as? Map<*, *> ?: return@mapNotNull null
        val qId = qMap["id"]?.toString() ?: ""
        
        // Handle localized map or simple string for questionText
        val qText = when (val qTextVal = qMap["questionText"]) {
            is Map<*, *> -> {
                if (language == Language.ENGLISH) {
                    qTextVal["english"]?.toString() ?: qTextVal["telugu"]?.toString() ?: ""
                } else {
                    qTextVal["telugu"]?.toString() ?: qTextVal["english"]?.toString() ?: ""
                }
            }
            else -> qTextVal?.toString() ?: ""
        }
        
        val rawOpts = qMap["options"] as? List<*>
        val optionsList = rawOpts?.mapNotNull { oObj ->
            val oMap = oObj as? Map<*, *> ?: return@mapNotNull null
            val oId = oMap["id"]?.toString() ?: ""
            
            // Handle localized map or simple string for option text
            val oText = when (val oTextVal = oMap["text"]) {
                is Map<*, *> -> {
                    if (language == Language.ENGLISH) {
                        oTextVal["english"]?.toString() ?: oTextVal["telugu"]?.toString() ?: ""
                    } else {
                        oTextVal["telugu"]?.toString() ?: oTextVal["english"]?.toString() ?: ""
                    }
                }
                else -> oTextVal?.toString() ?: ""
            }
            
            val oNext = oMap["nextQuestionId"]?.toString()
            SurveyOption(id = oId, text = oText, nextQuestionId = oNext)
        } ?: emptyList()
        SurveyQuestion(id = qId, questionText = qText, options = optionsList)
    } ?: emptyList()
    
    val isMultiPage = data["isMultiPage"] as? Boolean ?: false
    val fakeVotesBase = (data["fakeVotesBase"] as? Number)?.toInt() ?: 11000
    val surveyCreatedAt = when (val sca = data["surveyCreatedAt"]) {
        null -> postTimestamp
        is Number -> sca.toLong()
        else -> {
            if (sca::class.java.simpleName == "Timestamp" || sca.javaClass.name.contains("Timestamp")) {
                try {
                    val toDateMethod = sca.javaClass.getMethod("toDate")
                    val date = toDateMethod.invoke(sca) as java.util.Date
                    date.time
                } catch (e: Exception) {
                    postTimestamp
                }
            } else if (sca is java.util.Date) {
                sca.time
            } else {
                postTimestamp
            }
        }
    }
    
    val votes = java.util.HashMap<String, Int>()
    val votesRaw = data["votes"] as? Map<*, *>
    if (votesRaw != null) {
        val entries = votesRaw.entries
        for (entry in entries) {
            val k = entry.key?.toString() ?: ""
            val v = (entry.value as? Number)?.toInt() ?: 0
            votes.put(k, v)
        }
    }

    val realVotesCount = (data["realVotesCount"] as? Number)?.toInt() ?: 0
    val expiryTimestamp = (data["expiryTimestamp"] as? Number)?.toLong()
    val mediaUrls = (data["mediaUrls"] as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
    val mediaTypes = (data["mediaTypes"] as? List<*>)?.mapNotNull { typeStr ->
        if (typeStr?.toString() == "VIDEO") MediaType.VIDEO else MediaType.IMAGE
    } ?: emptyList()

    val district = data["district"]?.toString() ?: "State"
    val constituency = data["constituency"]?.toString()
    val mandal = data["mandal"]?.toString()
    val state = data["state"]?.toString()
    val stateCode = data["stateCode"]?.toString()
    val postLanguage = data["language"]?.toString()
    val category = data["category"]?.toString() ?: "General News"
    val status = data["status"]?.toString()
    val notificationTitle = data["notificationTitle"]?.toString()

    return NewsPost(
        id = id,
        headline = headline,
        content = content,
        fullStory = fullStory,
        mediaUrl = mediaUrl,
        mediaType = mediaType,
        youtubeUrl = youtubeUrl,
        thumbnailUrl = thumbnailUrl,
        postFormat = postFormat,
        reporter = reporter,
        location = location,
        timestamp = postTimestamp,
        categories = categories,
        likes = likes,
        comments = comments,
        shares = shares,
        tags = tags,
        entities = entities,
        localAdUrl = localAdUrl,
        localAdContact = localAdContact,
        originalUrl = originalUrl,
        affiliateUrl = affiliateUrl,
        verificationStatus = verificationStatus,
        verificationReason = verificationReason,
        type = type,
        approved = approved,
        aiProcessed = aiProcessed,
        isReporter = isReporter,
        isCitizen = isCitizen,
        surveyQuestions = surveyQuestions,
        isMultiPage = isMultiPage,
        fakeVotesBase = fakeVotesBase,
        surveyCreatedAt = surveyCreatedAt,
        votes = votes,
        realVotesCount = realVotesCount,
        expiryTimestamp = expiryTimestamp,
        mediaUrls = mediaUrls,
        mediaTypes = mediaTypes,
        district = district,
        constituency = constituency,
        mandal = mandal,
        state = state,
        stateCode = stateCode,
        language = postLanguage,
        category = category,
        status = status,
        notificationTitle = notificationTitle,
        rejectionReason = data["rejectionReason"]?.toString(),
        error = data["error"]?.toString() ?: data["lastProcessingError"]?.toString(),
        isDuplicate = data["isDuplicate"] as? Boolean ?: false,
        webOnly = (data["webOnly"] as? Boolean) == true,
        isSpecialStory = (data["isSpecialStory"] as? Boolean) == true,
        isNationalBroadcast = (data["isNationalBroadcast"] as? Boolean) == true,
        broadcastGroupId = data["broadcastGroupId"]?.toString(),
        qualityScore = (data["qualityScore"] as? Number)?.toDouble() ?: 5.0,
        originalReporterId = originalReporterId ?: finalReporterId.takeIf { it.isNotBlank() }
    )
}
