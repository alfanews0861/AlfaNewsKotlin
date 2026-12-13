package com.alfanews.telugu.utils

import com.alfanews.telugu.models.Language
import java.util.Locale

data class ActiveReporterAreaRecord(
    val id: String? = null,
    val role: Any? = null,
    val district: String? = null,
    val stateDistrict: String? = null,
    val assignedMandal: String? = null,
    val mandal: String? = null,
    val mandalam: String? = null,
    val selectedMandal: String? = null,
    val suspended: Boolean? = null,
    val previouslyDowngraded: Boolean? = null
)

data class VacantMandalResolution(
    val targetMandal: String,
    val userMandal: String?,
    val isNeighborMandal: Boolean,
    val userMandalOccupied: Boolean
)

data class RecruitmentAdLocalizedCopy(
    val lang: Language,
    val topTag: String,
    val loadingText: String,
    val kicker: String,
    val subHeadline: String,
    val fallbackHeadline: String,
    val bodyText: String,
    val highlights: Triple<String, String, String>,
    val ctaLabel: String,
    val swipeHint: String,
    val contentDescription: String
)

/**
 * Pure mandal/tehsil/taluka normalization, cross-script phonetic matching (English <-> Telugu/Indic),
 * reporter vacancy resolution, and 5-language state-native editorial copy generator.
 * Mirrors web/src/utils/mandalVacancyResolver.ts with 100% parity.
 */
object MandalVacancyResolver {

    private val ZERO_WIDTH_REGEX = Regex("[\\u200B-\\u200D\\uFEFF]")
    private val SUFFIX_REGEX = Regex("(మండలం|మండల|mandalam|mandal|tehsil|taluka|taluk|sub-division|subdivision)$", RegexOption.IGNORE_CASE)
    private val PUNCT_SPACE_REGEX = Regex("[\\s.\\-_,()/]+")
    private val GEO_ADMIN_NOISE_REGEX = Regex(
        "\\b(municipal corporation|municipality|corporation|mandalam|mandal|tehsil|taluka|taluk|sub-division|subdivision|district|division|block|tahsil|urban local body|gram panchayat)\\b|(మండలం|మండల|జిల్లా|మున్సిపాలిటీ|నగరపాలక సంస్థ|తహసీల్|తాలూకా|तहसील|जिला|ਤਹਿਸੀਲ|ਜ਼ਿਲ੍ਹਾ|તાલુકો|જિલ્લો)",
        RegexOption.IGNORE_CASE
    )
    private val NON_ALPHA_REGEX = Regex("[^a-z]")
    private val REPEATED_CHAR_REGEX = Regex("(.)\\1+")
    private val VOWEL_REGEX = Regex("[aeiou]")
    private val SOFT_C_REGEX = Regex("c(?=[eiy])")
    private val HARD_C_REGEX = Regex("c(?!h)")
    private val TRAILING_M_REGEX = Regex("m$")
    private val WHITESPACE_SPLIT_REGEX = Regex("\\s+")
    private val SEPARATOR_CLEAN_REGEX = Regex("[(),._/\\-]+")

    private enum class AreaQualifier {
        URBAN, RURAL, EAST, WEST, NORTH, SOUTH, CENTRAL
    }

    private val QUALIFIER_PATTERNS: List<Pair<AreaQualifier, Regex>> = listOf(
        AreaQualifier.RURAL to Regex("(\\brural\\b|రూరల్|గ్రామీణ|ग्रामीण|ਗ੍ਰਾਮੀਣ|ગ્રામીણ)", RegexOption.IGNORE_CASE),
        AreaQualifier.URBAN to Regex("(\\burban\\b|\\bsadar\\b|అర్బన్|నగర|शहरी|सदर|ਸ਼ਹਿਰੀ|શહેરી)", RegexOption.IGNORE_CASE),
        AreaQualifier.CENTRAL to Regex("(\\bcentral\\b|సెంట్రల్|మధ్య|मध्य)", RegexOption.IGNORE_CASE),
        AreaQualifier.EAST to Regex("(\\beast\\b|తూర్పు|पूर्व|ਪੂਰਬ|પૂર્વ)", RegexOption.IGNORE_CASE),
        AreaQualifier.WEST to Regex("(\\bwest\\b|పశ్చిమ|पश्चिम|ਪੱਛਮ|પશ્ચિમ)", RegexOption.IGNORE_CASE),
        AreaQualifier.NORTH to Regex("(\\bnorth\\b|ఉత్తర|उत्तर|ਉੱਤਰ|ઉત્તર)", RegexOption.IGNORE_CASE),
        AreaQualifier.SOUTH to Regex("(\\bsouth\\b|దక్షిణ|दक्षिण|ਦੱਖਣ|દક્ષિણ)", RegexOption.IGNORE_CASE)
    )

    private val TELUGU_VOWELS: Map<Char, String> = mapOf(
        'అ' to "a", 'ఆ' to "a", 'ఇ' to "i", 'ఈ' to "i", 'ఉ' to "u", 'ఊ' to "u", 'ఋ' to "ru",
        'ఎ' to "e", 'ఏ' to "e", 'ఐ' to "ai", 'ఒ' to "o", 'ఓ' to "o", 'ఔ' to "au"
    )

    private val TELUGU_CONSONANTS: Map<Char, String> = mapOf(
        'క' to "k", 'ఖ' to "kh", 'గ' to "g", 'ఘ' to "gh", 'ఙ' to "n",
        'చ' to "ch", 'ఛ' to "ch", 'జ' to "j", 'ఝ' to "jh", 'ఞ' to "n",
        'ట' to "t", 'ఠ' to "th", 'డ' to "d", 'ఢ' to "dh", 'ణ' to "n",
        'త' to "t", 'థ' to "th", 'ద' to "d", 'ధ' to "dh", 'న' to "n",
        'ప' to "p", 'ఫ' to "ph", 'బ' to "b", 'భ' to "bh", 'మ' to "m",
        'య' to "y", 'ర' to "r", 'ఱ' to "r", 'ల' to "l", 'ళ' to "l", 'వ' to "v",
        'శ' to "sh", 'ష' to "sh", 'స' to "s", 'హ' to "h"
    )

    private val TELUGU_MATRAS: Map<Char, String> = mapOf(
        'ా' to "a", 'ి' to "i", 'ీ' to "i", 'ు' to "u", 'ూ' to "u", 'ృ' to "ru",
        'ె' to "e", 'ే' to "e", 'ై' to "ai", 'ొ' to "o", 'ో' to "o", 'ౌ' to "au"
    )

    private val DEVANAGARI_MAP: Map<Char, String> = mapOf(
        'अ' to "a", 'आ' to "a", 'इ' to "i", 'ई' to "i", 'उ' to "u", 'ऊ' to "u", 'ऋ' to "ri",
        'ए' to "e", 'ऐ' to "ai", 'ओ' to "o", 'औ' to "au",
        'क' to "k", 'ख' to "kh", 'ग' to "g", 'घ' to "gh", 'च' to "ch", 'छ' to "ch", 'ज' to "j", 'झ' to "jh",
        'ट' to "t", 'ठ' to "th", 'ड' to "d", 'ढ' to "dh", 'ण' to "n", 'त' to "t", 'थ' to "th", 'द' to "d", 'ध' to "dh", 'न' to "n",
        'प' to "p", 'फ' to "ph", 'ब' to "b", 'भ' to "bh", 'म' to "m", 'य' to "y", 'र' to "r", 'ल' to "l", 'व' to "v",
        'श' to "sh", 'ष' to "sh", 'स' to "s", 'ह' to "h",
        'ा' to "a", 'ि' to "i", 'ी' to "i", 'ु' to "u", 'ू' to "u", 'े' to "e", 'ै' to "ai", 'ो' to "o", 'ौ' to "au",
        'ं' to "n", 'ँ' to "n", '्' to ""
    )

    private val GURMUKHI_MAP: Map<Char, String> = mapOf(
        'ਅ' to "a", 'ਆ' to "a", 'ਇ' to "i", 'ਈ' to "i", 'ਉ' to "u", 'ਊ' to "u", 'ਏ' to "e", 'ਐ' to "ai", 'ਓ' to "o", 'ਔ' to "au",
        'ਕ' to "k", 'ਖ' to "kh", 'ਗ' to "g", 'ਘ' to "gh", 'ਚ' to "ch", 'ਛ' to "ch", 'ਜ' to "j", 'ਝ' to "jh",
        'ਟ' to "t", 'ਠ' to "th", 'ਡ' to "d", 'ਢ' to "dh", 'ਣ' to "n", 'ਤ' to "t", 'ਥ' to "th", 'ਦ' to "d", 'ਧ' to "dh", 'ਨ' to "n",
        'ਪ' to "p", 'ਫ' to "ph", 'ਬ' to "b", 'ਭ' to "bh", 'ਮ' to "m", 'ਯ' to "y", 'ਰ' to "r", 'ਲ' to "l", 'ਵ' to "v", 'ਸ' to "s", 'ਹ' to "h",
        'ਾ' to "a", 'ਿ' to "i", 'ੀ' to "i", 'ੁ' to "u", 'ੂ' to "u", 'ੇ' to "e", 'ੈ' to "ai", 'ੋ' to "o", 'ੌ' to "au",
        'ਂ' to "n", 'ੰ' to "n", '੍' to ""
    )

    private val GUJARATI_MAP: Map<Char, String> = mapOf(
        'અ' to "a", 'આ' to "a", 'ઇ' to "i", 'ઈ' to "i", 'ઉ' to "u", 'ઊ' to "u", 'એ' to "e", 'ઐ' to "ai", 'ઓ' to "o", 'ઔ' to "au",
        'ક' to "k", 'ખ' to "kh", 'ગ' to "g", 'ઘ' to "gh", 'ચ' to "ch", 'છ' to "ch", 'જ' to "j", 'ઝ' to "jh",
        'ટ' to "t", 'ઠ' to "th", 'ડ' to "d", 'ઢ' to "dh", 'ણ' to "n", 'ત' to "t", 'થ' to "th", 'દ' to "d", 'ધ' to "dh", 'ન' to "n",
        'પ' to "p", 'ફ' to "ph", 'બ' to "b", 'ભ' to "bh", 'મ' to "m", 'ય' to "y", 'ર' to "r", 'લ' to "l", 'ળ' to "l", 'વ' to "v",
        'શ' to "sh", 'ષ' to "sh", 'સ' to "s", 'હ' to "h",
        'ા' to "a", 'િ' to "i", 'ી' to "i", 'ુ' to "u", 'ૂ' to "u", 'ે' to "e", 'ૈ' to "ai", 'ો' to "o", 'ૌ' to "au",
        'ં' to "n", '્' to ""
    )

    fun normalizeMandalName(raw: String?): String {
        if (raw.isNullOrBlank()) return ""
        var cleaned = raw.replace(ZERO_WIDTH_REGEX, "").trim().lowercase(Locale.ROOT)
        cleaned = cleaned.replace(SUFFIX_REGEX, "").trim()
        cleaned = cleaned.replace(PUNCT_SPACE_REGEX, "")
        return cleaned
    }

    fun areMandalNamesEquivalent(a: String?, b: String?): Boolean {
        val na = normalizeMandalName(a)
        val nb = normalizeMandalName(b)
        return na.isNotEmpty() && na == nb
    }

    fun transliterateIndicToLatin(input: String): String {
        if (input.isEmpty()) return ""
        val cleaned = input.replace(ZERO_WIDTH_REGEX, "")
        val sb = StringBuilder(cleaned.length * 2)
        var i = 0
        while (i < cleaned.length) {
            val ch = cleaned[i]
            val next = if (i + 1 < cleaned.length) cleaned[i + 1] else null

            val telCons = TELUGU_CONSONANTS[ch]
            if (telCons != null) {
                sb.append(telCons)
                if (next == '్') {
                    i += 2
                    continue
                } else if (next != null && TELUGU_MATRAS.containsKey(next)) {
                    sb.append(TELUGU_MATRAS[next])
                    i += 2
                    continue
                } else {
                    sb.append('a')
                    i++
                    continue
                }
            }
            TELUGU_VOWELS[ch]?.let {
                sb.append(it)
                i++
                continue
            }
            TELUGU_MATRAS[ch]?.let {
                sb.append(it)
                i++
                continue
            }
            if (ch == 'ం' || ch == 'ఁ') {
                sb.append('n')
                i++
                continue
            }
            if (ch == 'ః') {
                sb.append('h')
                i++
                continue
            }
            if (ch == '్') {
                i++
                continue
            }

            DEVANAGARI_MAP[ch]?.let {
                sb.append(it)
                i++
                continue
            }
            GURMUKHI_MAP[ch]?.let {
                sb.append(it)
                i++
                continue
            }
            GUJARATI_MAP[ch]?.let {
                sb.append(it)
                i++
                continue
            }

            sb.append(ch.lowercaseChar())
            i++
        }
        return sb.toString()
    }

    private fun extractBaseAndQualifier(raw: String): Pair<String, AreaQualifier?> {
        var working = raw
            .replace(ZERO_WIDTH_REGEX, "")
            .replace(SEPARATOR_CLEAN_REGEX, " ")
            .replace(GEO_ADMIN_NOISE_REGEX, " ")
            .replace(WHITESPACE_SPLIT_REGEX, " ")
            .trim()

        var qualifier: AreaQualifier? = null
        for ((q, pattern) in QUALIFIER_PATTERNS) {
            if (pattern.containsMatchIn(working)) {
                qualifier = q
                working = working.replace(pattern, " ").replace(WHITESPACE_SPLIT_REGEX, " ").trim()
                break
            }
        }
        return working to qualifier
    }

    fun toPhoneticSkeleton(raw: String?): String {
        if (raw.isNullOrBlank()) return ""
        var latin = transliterateIndicToLatin(raw).lowercase(Locale.ROOT)
        latin = latin.replace(NON_ALPHA_REGEX, "")
        if (latin.isEmpty()) return ""

        latin = latin
            .replace(SOFT_C_REGEX, "s")
            .replace(HARD_C_REGEX, "k")
            .replace("ch", "c")
            .replace("ph", "p")
            .replace("bh", "b")
            .replace("dh", "d")
            .replace("th", "t")
            .replace("kh", "k")
            .replace("gh", "g")
            .replace("jh", "j")
            .replace("sh", "s")
            .replace("zh", "l")
            .replace("x", "ks")
            .replace("q", "k")
            .replace("w", "v")
            .replace("z", "j")
            .replace("y", "i")
            .replace(TRAILING_M_REGEX, "n")

        latin = latin.replace(REPEATED_CHAR_REGEX, "$1")
        val first = latin.first()
        val rest = latin.substring(1).replace(VOWEL_REGEX, "")
        return (first + rest).replace(REPEATED_CHAR_REGEX, "$1")
    }

    private data class IndexedMandal(
        val name: String,
        val norm: String,
        val baseNorm: String,
        val baseSkeleton: String,
        val fullSkeleton: String,
        val qualifier: AreaQualifier?
    )

    fun matchGeoAddressToMandal(
        districtMandals: List<String>,
        geoCandidates: List<String?>
    ): String? {
        val cleanMandals = districtMandals
            .map { it.trim() }
            .filter { it.isNotEmpty() && it != "మండలం/పట్టణం" }
        if (cleanMandals.isEmpty()) return null

        val indexedMandals = cleanMandals.map { name ->
            val (baseRaw, qualifier) = extractBaseAndQualifier(name)
            IndexedMandal(
                name = name,
                norm = normalizeMandalName(name),
                baseNorm = normalizeMandalName(baseRaw),
                baseSkeleton = toPhoneticSkeleton(baseRaw),
                fullSkeleton = toPhoneticSkeleton(name),
                qualifier = qualifier
            )
        }

        val cleanCandidates = geoCandidates
            .mapNotNull { it?.trim() }
            .filter { it.length >= 2 }

        for (candidate in cleanCandidates) {
            val candNorm = normalizeMandalName(candidate)
            val (baseRaw, qualifier) = extractBaseAndQualifier(candidate)
            val candBaseNorm = normalizeMandalName(baseRaw)
            val candBaseSkel = toPhoneticSkeleton(baseRaw)
            val candFullSkel = toPhoneticSkeleton(candidate)

            // 1. Exact normalized match
            if (candNorm.isNotEmpty()) {
                indexedMandals.firstOrNull { it.norm == candNorm }?.let { return it.name }
            }

            // 2. Exact base skeleton match with Urban/Rural/Directional qualifier awareness
            if (candBaseSkel.length >= 3) {
                val baseMatches = indexedMandals.filter { m ->
                    (candBaseNorm.isNotEmpty() && m.baseNorm == candBaseNorm) ||
                        (m.baseSkeleton.length >= 3 && m.baseSkeleton == candBaseSkel)
                }
                if (baseMatches.isNotEmpty()) {
                    if (qualifier != null) {
                        baseMatches.firstOrNull { it.qualifier == qualifier }?.let { return it.name }
                    } else {
                        baseMatches.firstOrNull { it.qualifier == null }?.let { return it.name }
                        baseMatches.firstOrNull { it.qualifier == AreaQualifier.URBAN }?.let { return it.name }
                        baseMatches.firstOrNull { it.qualifier == AreaQualifier.CENTRAL }?.let { return it.name }
                        baseMatches.firstOrNull { it.qualifier != AreaQualifier.RURAL }?.let { return it.name }
                    }
                    return baseMatches.first().name
                }
            }

            // 3. Exact full skeleton match
            if (candFullSkel.length >= 4) {
                indexedMandals.firstOrNull { it.fullSkeleton == candFullSkel }?.let { return it.name }
            }

            // 4. Conservative containment fallback for longer names
            if (candBaseSkel.length >= 5) {
                val contained = indexedMandals.filter { m ->
                    m.baseSkeleton.length >= 5 &&
                        (candBaseSkel.contains(m.baseSkeleton) || m.baseSkeleton.contains(candBaseSkel))
                }
                if (contained.size == 1) return contained.first().name
                if (contained.size > 1 && qualifier != null) {
                    contained.firstOrNull { it.qualifier == qualifier }?.let { return it.name }
                }
            }
        }

        return null
    }

    fun matchGeoDistrict(
        stateDistricts: List<String>,
        geoDistrictCandidates: List<String?>,
        isDistrictAliasMatch: ((candidate: String, canonicalDistrict: String) -> Boolean)? = null
    ): String? {
        val cleanCandidates = geoDistrictCandidates
            .mapNotNull { it?.trim() }
            .filter { it.length >= 2 }
        if (cleanCandidates.isEmpty() || stateDistricts.isEmpty()) return null

        if (isDistrictAliasMatch != null) {
            for (cand in cleanCandidates) {
                stateDistricts.firstOrNull { dist -> isDistrictAliasMatch(cand, dist) }?.let { return it }
            }
        }

        for (cand in cleanCandidates) {
            val (baseRaw, _) = extractBaseAndQualifier(cand)
            val candSkel = toPhoneticSkeleton(baseRaw)
            if (candSkel.length < 3) continue

            val exact = stateDistricts.firstOrNull { dist ->
                val distBase = extractBaseAndQualifier(dist).first
                val distSkel = toPhoneticSkeleton(distBase)
                if (distSkel == candSkel) return@firstOrNull true

                val distTokenSkels = distBase
                    .split(WHITESPACE_SPLIT_REGEX)
                    .map { toPhoneticSkeleton(it) }
                    .filter { it.length >= 3 }
                if (distTokenSkels.contains(candSkel)) return@firstOrNull true

                distSkel.length >= 4 &&
                    candSkel.length >= 4 &&
                    (candSkel.contains(distSkel) || distSkel.contains(candSkel))
            }
            if (exact != null) return exact
        }

        return null
    }

    fun isActiveReporterRole(role: Any?): Boolean {
        if (role == null) return false
        if (role is Number) {
            val idx = role.toInt()
            return idx == 2 || idx == 3
        }
        val normalized = role.toString().trim().uppercase(Locale.ROOT)
        return normalized == "REPORTER" ||
            normalized == "STAFF_REPORTER" ||
            normalized == "REGIONAL_INCHARGE" ||
            normalized == "2" ||
            normalized == "2.0" ||
            normalized == "3" ||
            normalized == "3.0"
    }

    fun extractActiveOccupiedMandals(reporters: List<ActiveReporterAreaRecord>): List<String> {
        val occupied = mutableListOf<String>()
        val seen = mutableSetOf<String>()

        for (rep in reporters) {
            if (rep.suspended == true || rep.previouslyDowngraded == true) continue
            if (rep.role != null && !isActiveReporterRole(rep.role)) continue

            val rawMandal = (
                rep.assignedMandal?.takeIf { it.isNotBlank() }
                    ?: rep.mandal?.takeIf { it.isNotBlank() }
                    ?: rep.mandalam?.takeIf { it.isNotBlank() }
                    ?: rep.selectedMandal?.takeIf { it.isNotBlank() }
                    ?: ""
                ).trim()

            if (rawMandal.isEmpty() || rawMandal == "N/A" || rawMandal == "మండలం/పట్టణం") continue

            val norm = normalizeMandalName(rawMandal)
            if (norm.isNotEmpty() && seen.add(norm)) {
                occupied.add(rawMandal)
            }
        }
        return occupied
    }

    fun isMandalOccupied(mandal: String, occupiedMandals: List<String>): Boolean {
        val targetNorm = normalizeMandalName(mandal)
        if (targetNorm.isEmpty()) return false
        return occupiedMandals.any { normalizeMandalName(it) == targetNorm }
    }

    fun resolveVacantMandalInDistrict(
        districtMandals: List<String>,
        occupiedMandals: List<String>,
        userMandal: String? = null,
        siblingMandals: List<String> = emptyList()
    ): VacantMandalResolution? {
        val cleanMandals = districtMandals
            .map { it.trim() }
            .filter { it.isNotEmpty() && it != "మండలం/పట్టణం" }

        val trimmedUserMandal = (userMandal ?: "").trim()
        val userNorm = normalizeMandalName(trimmedUserMandal)

        val matchedIndex = if (userNorm.isNotEmpty()) {
            cleanMandals.indexOfFirst { normalizeMandalName(it) == userNorm }
        } else {
            -1
        }
        val canonicalUserMandal = when {
            matchedIndex >= 0 -> cleanMandals[matchedIndex]
            trimmedUserMandal.isNotEmpty() -> trimmedUserMandal
            else -> null
        }

        // Step 1: Check user's own mandal first
        if (canonicalUserMandal != null) {
            if (!isMandalOccupied(canonicalUserMandal, occupiedMandals)) {
                return VacantMandalResolution(
                    targetMandal = canonicalUserMandal,
                    userMandal = canonicalUserMandal,
                    isNeighborMandal = false,
                    userMandalOccupied = false
                )
            }
        }

        // Step 2a: Prefer vacant sibling mandals in the same constituency
        for (sib in siblingMandals) {
            val sibTrim = sib.trim()
            if (sibTrim.isEmpty()) continue
            if (userNorm.isNotEmpty() && normalizeMandalName(sibTrim) == userNorm) continue
            if (!isMandalOccupied(sibTrim, occupiedMandals)) {
                return VacantMandalResolution(
                    targetMandal = sibTrim,
                    userMandal = canonicalUserMandal,
                    isNeighborMandal = canonicalUserMandal != null,
                    userMandalOccupied = canonicalUserMandal != null
                )
            }
        }

        if (cleanMandals.isEmpty()) return null

        // Step 2b: Search outward from user's mandal index in district list
        if (matchedIndex >= 0) {
            val maxOffset = maxOf(matchedIndex, cleanMandals.size - 1 - matchedIndex)
            for (offset in 1..maxOffset) {
                val candidates = listOf(matchedIndex + offset, matchedIndex - offset)
                for (idx in candidates) {
                    if (idx < 0 || idx >= cleanMandals.size) continue
                    val candidate = cleanMandals[idx]
                    if (!isMandalOccupied(candidate, occupiedMandals)) {
                        return VacantMandalResolution(
                            targetMandal = candidate,
                            userMandal = canonicalUserMandal,
                            isNeighborMandal = true,
                            userMandalOccupied = true
                        )
                    }
                }
            }
            return null
        }

        // Step 2c: User mandal unknown or not in list -> first vacant mandal
        for (candidate in cleanMandals) {
            if (userNorm.isNotEmpty() && normalizeMandalName(candidate) == userNorm) continue
            if (!isMandalOccupied(candidate, occupiedMandals)) {
                return VacantMandalResolution(
                    targetMandal = candidate,
                    userMandal = canonicalUserMandal,
                    isNeighborMandal = canonicalUserMandal != null,
                    userMandalOccupied = canonicalUserMandal != null
                )
            }
        }

        return null
    }

    fun getAdjacentDistrictCandidates(
        stateDistricts: List<String>,
        currentDistrict: String,
        maxCount: Int = 2
    ): List<String> {
        if (stateDistricts.isEmpty() || maxCount <= 0) return emptyList()
        val normCurr = normalizeMandalName(currentDistrict)
        val idx = stateDistricts.indexOfFirst { normalizeMandalName(it) == normCurr }
        val result = mutableListOf<String>()

        if (idx >= 0) {
            val maxOffset = maxOf(idx, stateDistricts.size - 1 - idx)
            for (offset in 1..maxOffset) {
                if (result.size >= maxCount) break
                if (idx + offset < stateDistricts.size) {
                    result.add(stateDistricts[idx + offset])
                }
                if (result.size < maxCount && idx - offset >= 0) {
                    result.add(stateDistricts[idx - offset])
                }
            }
        } else {
            for (d in stateDistricts) {
                if (result.size >= maxCount) break
                result.add(d)
            }
        }
        return result
    }

    fun getRecruitmentAdCopy(
        lang: Language,
        subDistrictLabel: String,
        districtDisplay: String = "",
        targetMandal: String = "",
        userMandal: String = "",
        isNeighbor: Boolean = false
    ): RecruitmentAdLocalizedCopy {
        val dist = districtDisplay.trim()
        val mandal = targetMandal.trim()
        val ownMandal = userMandal.trim()
        val sub = subDistrictLabel.trim()

        return when (lang) {
            Language.HINDI -> {
                val subHi = sub.ifEmpty { "तहसील" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "आपकी नजदीकी $subHi · $dist जिला"
                    dist.isNotEmpty() -> "$dist जिला · स्थानीय रिपोर्टर अवसर"
                    else -> "अल्फा न्यूज़ · स्थानीय रिपोर्टर अवसर"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal के पास स्थित $mandal $subHi की ताज़ा स्थानीय खबरें, जनसमस्याएं और विकास की खबरें लोगों तक पहुँचाने के लिए इच्छुक रिपोर्टर चाहिए।"
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist जिले की " else ""}$mandal $subHi की ताज़ा स्थानीय खबरें, जनसमस्याएं और विकास की खबरें लोगों तक पहुँचाने के लिए इच्छुक स्थानीय रिपोर्टर चाहिए।"
                    else ->
                        "आपके क्षेत्र की ताज़ा स्थानीय खबरें, जनसमस्याएं और विकास की जानकारी लोगों तक पहुँचाने के लिए इच्छुक स्थानीय रिपोर्टर चाहिए।"
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.HINDI,
                    topTag = "विज्ञापन · संपादकीय डेस्क",
                    loadingText = "आपके क्षेत्र की जानकारी देखी जा रही है...",
                    kicker = kicker,
                    subHeadline = "$subHi के लिए रिपोर्टर चाहिए",
                    fallbackHeadline = "आपकी $subHi के लिए रिपोर्टर चाहिए",
                    bodyText = bodyText,
                    highlights = Triple("प्रेस आईडी कार्ड", "त्वरित समाचार प्रकाशन", "संपादकीय सहयोग"),
                    ctaLabel = "अभी आवेदन करें",
                    swipeHint = "↑ अगली खबर के लिए ऊपर स्वाइप करें",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subHi के लिए रिपोर्टर चाहिए - अभी आवेदन करें" else "स्थानीय रिपोर्टर चाहिए - अभी आवेदन करें"
                )
            }

            Language.PUNJABI -> {
                val subPa = sub.ifEmpty { "ਤਹਿਸੀਲ" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "ਤੁਹਾਡੀ ਨੇੜਲੀ $subPa · $dist ਜ਼ਿਲ੍ਹਾ"
                    dist.isNotEmpty() -> "$dist ਜ਼ਿਲ੍ਹਾ · ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਮੌਕਾ"
                    else -> "ਅਲਫ਼ਾ ਨਿਊਜ਼ · ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਮੌਕਾ"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal ਦੇ ਨੇੜੇ $mandal $subPa ਦੀਆਂ ਤਾਜ਼ਾ ਸਥਾਨਕ ਖ਼ਬਰਾਂ, ਲੋਕ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਵਿਕਾਸ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲੋਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਦਿਲਚਸਪੀ ਰੱਖਣ ਵਾਲੇ ਰਿਪੋਰਟਰ ਦੀ ਲੋੜ ਹੈ।"
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist ਜ਼ਿਲ੍ਹੇ ਦੀ " else ""}$mandal $subPa ਦੀਆਂ ਤਾਜ਼ਾ ਸਥਾਨਕ ਖ਼ਬਰਾਂ, ਲੋਕ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਵਿਕਾਸ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲੋਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਦਿਲਚਸਪੀ ਰੱਖਣ ਵਾਲੇ ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਦੀ ਲੋੜ ਹੈ।"
                    else ->
                        "ਤੁਹਾਡੇ ਇਲਾਕੇ ਦੀਆਂ ਤਾਜ਼ਾ ਸਥਾਨਕ ਖ਼ਬਰਾਂ, ਲੋਕ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਵਿਕਾਸ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲੋਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਸਥਾਨਕ ਰਿਪੋਰਟਰਾਂ ਦੀ ਲੋੜ ਹੈ।"
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.PUNJABI,
                    topTag = "ਇਸ਼ਤਿਹਾਰ · ਸੰਪਾਦਕੀ ਡੈਸਕ",
                    loadingText = "ਤੁਹਾਡੇ ਇਲਾਕੇ ਦੀ ਜਾਣਕਾਰੀ ਜਾਂਚੀ ਜਾ ਰਹੀ ਹੈ...",
                    kicker = kicker,
                    subHeadline = "$subPa ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ",
                    fallbackHeadline = "ਤੁਹਾਡੀ $subPa ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ",
                    bodyText = bodyText,
                    highlights = Triple("ਪ੍ਰੈੱਸ ਆਈਡੀ ਕਾਰਡ", "ਤੇਜ਼ ਖ਼ਬਰ ਪ੍ਰਕਾਸ਼ਨ", "ਸੰਪਾਦਕੀ ਸਹਿਯੋਗ"),
                    ctaLabel = "ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ",
                    swipeHint = "↑ ਅਗਲੀ ਖ਼ਬਰ ਲਈ ਉੱਪਰ ਸਵਾਈਪ ਕਰੋ",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subPa ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ - ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ" else "ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ - ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ"
                )
            }

            Language.GUJARATI -> {
                val subGu = sub.ifEmpty { "તાલુકો" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "તમારા નજીકનો $subGu · $dist જિલ્લો"
                    dist.isNotEmpty() -> "$dist જિલ્લો · સ્થાનિક રિપોર્ટર તક"
                    else -> "આલ્ફા ન્યૂઝ · સ્થાનિક રિપોર્ટર તક"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal નજીકના $mandal ${subGu}ના તાજા સ્થાનિક સમાચાર, લોકપ્રશ્નો અને વિકાસના સમાચારો લોકો સુધી પહોંચાડવા માટે ઉત્સુક રિપોર્ટર જોઈએ છે."
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist જિલ્લાના " else ""}$mandal ${subGu}ના તાજા સ્થાનિક સમાચાર, લોકપ્રશ્નો અને વિકાસના સમાચારો લોકો સુધી પહોંચાડવા માટે ઉત્સુક સ્થાનિક રિપોર્ટર જોઈએ છે."
                    else ->
                        "તમારા વિસ્તારના તાજા સ્થાનિક સમાચાર, લોકપ્રશ્નો અને વિકાસના સમાચારો લોકો સુધી પહોંચાડવા માટે સ્થાનિક રિપોર્ટર જોઈએ છે."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.GUJARATI,
                    topTag = "જાહેરાત · સંપાદકીય ડેસ્ક",
                    loadingText = "તમારા વિસ્તારની વિગતો તપાસવામાં આવી રહી છે...",
                    kicker = kicker,
                    subHeadline = "$subGu માટે રિપોર્ટર જોઈએ છે",
                    fallbackHeadline = "તમારા $subGu માટે રિપોર્ટર જોઈએ છે",
                    bodyText = bodyText,
                    highlights = Triple("પ્રેસ આઈડી કાર્ડ", "ઝડપી સમાચાર પ્રકાશન", "સંપાદકીય સહકાર"),
                    ctaLabel = "હમણાં અરજી કરો",
                    swipeHint = "↑ આગળના સમાચાર માટે ઉપર સ્વાઇપ કરો",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subGu માટે રિપોર્ટર જોઈએ છે - હમણાં અરજી કરો" else "સ્થાનિક રિપોર્ટર જોઈએ છે - હમણાં અરજી કરો"
                )
            }

            Language.TAMIL -> {
                val subTa = sub.ifEmpty { "வட்டம்" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "உங்கள் அருகிலுள்ள $subTa · $dist மாவட்டம்"
                    dist.isNotEmpty() -> "$dist மாவட்டம் · உள்ளூர் செய்தியாளர் வாய்ப்பு"
                    else -> "ஆல்பா நியூஸ் · உள்ளூர் செய்தியாளர் வாய்ப்பு"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal அருகிலுள்ள $mandal $subTa பகுதியின் உடனுக்குடன் உள்ளூர் செய்திகள், மக்கள் பிரச்சனைகள் மற்றும் வளர்ச்சித் தகவல்களை வழங்க ஆர்வமுள்ள செய்தியாளர் தேவை."
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist மாவட்ட " else ""}$mandal $subTa பகுதியின் உடனுக்குடன் உள்ளூர் செய்திகள், மக்கள் பிரச்சனைகள் மற்றும் வளர்ச்சித் தகவல்களை வழங்க ஆர்வமுள்ள உள்ளூர் செய்தியாளர் தேவை."
                    else ->
                        "உங்கள் பகுதியின் உள்ளூர் செய்திகள் மற்றும் மக்கள் பிரச்சனைகளை வழங்க ஆர்வமுள்ள உள்ளூர் செய்தியாளர்கள் தேவை."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.TAMIL,
                    topTag = "அறிவிப்பு · ஆசிரியர் குழு",
                    loadingText = "உங்கள் பகுதி விவரங்களை சரிபார்க்கிறது...",
                    kicker = kicker,
                    subHeadline = "$subTa செய்தியாளர் தேவை",
                    fallbackHeadline = "உங்கள் $subTa பகுதிக்கு செய்தியாளர் தேவை",
                    bodyText = bodyText,
                    highlights = Triple("பிரஸ் ஐடி கார்டு", "விரைவான செய்தி வெளியீடு", "ஆசிரியர் குழு ஆதரவு"),
                    ctaLabel = "இப்போதே விண்ணப்பிக்கவும்",
                    swipeHint = "↑ அடுத்த செய்திக்கு மேல்நோக்கி ஸ்வைப் செய்க",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subTa செய்தியாளர் தேவை - இப்போதே விண்ணப்பிக்கவும்" else "உள்ளூர் செய்தியாளர் தேவை - இப்போதே விண்ணப்பிக்கவும்"
                )
            }

            Language.KANNADA -> {
                val subKn = sub.ifEmpty { "ತಾಲೂಕು" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "ನಿಮ್ಮ ಸಮೀಪದ $subKn · $dist ಜಿಲ್ಲೆ"
                    dist.isNotEmpty() -> "$dist ಜಿಲ್ಲೆ · ಸ್ಥಳೀಯ ವರದಿಗಾರ ಅವಕಾಶ"
                    else -> "ಆಲ್ಫಾ ನ್ಯೂಸ್ · ಸ್ಥಳೀಯ ವರದಿಗಾರ ಅವಕಾಶ"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal ಸಮೀಪದ $mandal $subKn ವ್ಯಾಪ್ತಿಯ ತಾಜಾ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳು, ಜನಸಮಸ್ಯೆಗಳು ಮತ್ತು ಅಭಿವೃದ್ಧಿ ಮಾಹಿತಿಯನ್ನು ತಲುಪಿಸಲು ಆಸಕ್ತ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ."
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist ಜಿಲ್ಲೆಯ " else ""}$mandal $subKn ವ್ಯಾಪ್ತಿಯ ತಾಜಾ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳು, ಜನಸಮಸ್ಯೆಗಳು ಮತ್ತು ಅಭಿವೃದ್ಧಿ ಮಾಹಿತಿಯನ್ನು ತಲುಪಿಸಲು ಆಸಕ್ತ ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ."
                    else ->
                        "ನಿಮ್ಮ ಪ್ರದೇಶದ ತಾಜಾ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳು ಮತ್ತು ಜನಸಮಸ್ಯೆಗಳನ್ನು ತಲುಪಿಸಲು ಆಸಕ್ತ ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.KANNADA,
                    topTag = "ಪ್ರಕಟಣೆ · ಸಂಪಾದಕೀಯ ತಂಡ",
                    loadingText = "ನಿಮ್ಮ ಪ್ರದೇಶದ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...",
                    kicker = kicker,
                    subHeadline = "$subKn ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ",
                    fallbackHeadline = "ನಿಮ್ಮ $subKn ಪ್ರದೇಶಕ್ಕೆ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ",
                    bodyText = bodyText,
                    highlights = Triple("ಪ್ರೆಸ್ ಐಡಿ ಕಾರ್ಡ್", "ವೇಗದ ಸುದ್ದಿ ಪ್ರಕಟಣೆ", "ಸಂಪಾದಕೀಯ ಬೆಂಬಲ"),
                    ctaLabel = "ಈಗಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ",
                    swipeHint = "↑ ಮುಂದಿನ ಸುದ್ದಿಗಾಗಿ ಮೇಲೆ ಸ್ವೈಪ್ ಮಾಡಿ",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subKn ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ - ಈಗಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ" else "ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ - ಈಗಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ"
                )
            }

            Language.MALAYALAM -> {
                val subMl = sub.ifEmpty { "താലൂക്ക്" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "നിങ്ങളുടെ സമീപ $subMl · $dist ജില്ല"
                    dist.isNotEmpty() -> "$dist ജില്ല · പ്രാദേശിക റിപ്പോർട്ടർ അവസരം"
                    else -> "ആൽഫ ന്യൂസ് · പ്രാദേശിക റിപ്പോർട്ടർ അവസരം"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal സമീപമുള്ള $mandal $subMl പ്രദേശത്തെ ഏറ്റവും പുതിയ പ്രാദേശിക വാർത്തകളും പൊതുജന പ്രശ്നങ്ങളും റിപ്പോർട്ട് ചെയ്യാൻ താൽപ്പര്യമുള്ള റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്."
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist ജില്ലയിലെ " else ""}$mandal $subMl പ്രദേശത്തെ ഏറ്റവും പുതിയ പ്രാദേശിക വാർത്തകളും പൊതുജന പ്രശ്നങ്ങളും റിപ്പോർട്ട് ചെയ്യാൻ താൽപ്പര്യമുള്ള പ്രാദേശിക റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്."
                    else ->
                        "നിങ്ങളുടെ പ്രദേശത്തെ പ്രാദേശിക വാർത്തകളും പൊതുജന പ്രശ്നങ്ങളും റിപ്പോർട്ട് ചെയ്യാൻ താൽപ്പര്യമുള്ള പ്രാദേശിക റിപ്പോർട്ടർമാരെ ആവശ്യമുണ്ട്."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.MALAYALAM,
                    topTag = "അറിയിപ്പ് · എഡിറ്റോറിയൽ ഡെസ്ക്",
                    loadingText = "നിങ്ങളുടെ പ്രദേശത്തെ വിവരങ്ങൾ പരിശോധിക്കുന്നു...",
                    kicker = kicker,
                    subHeadline = "$subMl റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്",
                    fallbackHeadline = "നിങ്ങളുടെ $subMl മേഖലയിൽ റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്",
                    bodyText = bodyText,
                    highlights = Triple("പ്രസ് ഐഡി കാർഡ്", "വേഗത്തിലുള്ള വാർത്താ പ്രസിദ്ധീകരണം", "എഡിറ്റോറിയൽ പിന്തുണ"),
                    ctaLabel = "ഇപ്പോൾ അപേക്ഷിക്കുക",
                    swipeHint = "↑ അടുത്ത വാർത്തയ്ക്കായി മുകളിലേക്ക് സ്വൈപ്പ് ചെയ്യുക",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subMl റിപ്പോർട്ടറെ ആവശ്യമുണ്ട് - ഇപ്പോൾ അപേക്ഷിക്കുക" else "പ്രാദേശിക റിപ്പോർട്ടറെ ആവശ്യമുണ്ട് - ഇപ്പോൾ അപേക്ഷിക്കുക"
                )
            }

            Language.MARATHI -> {
                val subMr = sub.ifEmpty { "तालुका" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "तुमच्या जवळील $subMr · $dist जिल्हा"
                    dist.isNotEmpty() -> "$dist जिल्हा · स्थानिक प्रतिनिधी संधी"
                    else -> "अल्फा न्यूज · स्थानिक प्रतिनिधी संधी"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal जवळील $mandal $subMr परिसरातील ताज्या स्थानिक बातम्या, जनसमस्या आणि विकासकामे लोकांपर्यंत पोहोचवण्यासाठी इच्छुक प्रतिनिधी हवे आहेत."
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist जिल्ह्यातील " else ""}$mandal $subMr परिसरातील ताज्या स्थानिक बातम्या, जनसमस्या आणि विकासकामे लोकांपर्यंत पोहोचवण्यासाठी इच्छुक स्थानिक प्रतिनिधी हवे आहेत."
                    else ->
                        "तुमच्या परिसरातील ताज्या स्थानिक बातम्या आणि जनसमस्या लोकांपर्यंत पोहोचवण्यासाठी स्थानिक प्रतिनिधी हवे आहेत."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.MARATHI,
                    topTag = "जाहिरात · संपादकीय डेस्क",
                    loadingText = "तुमच्या परिसराची माहिती तपासली जात आहे...",
                    kicker = kicker,
                    subHeadline = "$subMr प्रतिनिधी हवे आहेत",
                    fallbackHeadline = "तुमच्या $subMr साठी प्रतिनिधी हवे आहेत",
                    bodyText = bodyText,
                    highlights = Triple("प्रेस आयडी कार्ड", "जलद बातमी प्रकाशन", "संपादकीय सहकार्य"),
                    ctaLabel = "आत्ताच अर्ज करा",
                    swipeHint = "↑ पुढील बातमीसाठी वर स्वाइप करा",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subMr प्रतिनिधी हवे आहेत - आत्ताच अर्ज करा" else "स्थानिक प्रतिनिधी हवे आहेत - आत्ताच अर्ज करा"
                )
            }

            Language.BENGALI -> {
                val subBn = sub.ifEmpty { "মহকুমা" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "আপনার কাছের $subBn · $dist জেলা"
                    dist.isNotEmpty() -> "$dist জেলা · স্থানীয় প্রতিবেদক সুযোগ"
                    else -> "আলফা নিউজ · স্থানীয় প্রতিবেদক সুযোগ"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal এর কাছাকাছি $mandal $subBn এলাকার স্থানীয় সংবাদ, জনসমস্যা ও উন্নয়নের খবর মানুষের কাছে পৌঁছে দিতে আগ্রহী প্রতিবেদক প্রয়োজন।"
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist জেলার " else ""}$mandal $subBn এলাকার স্থানীয় সংবাদ, জনসমস্যা ও উন্নয়নের খবর মানুষের কাছে পৌঁছে দিতে আগ্রহী স্থানীয় প্রতিবেদক প্রয়োজন।"
                    else ->
                        "আপনার এলাকার স্থানীয় সংবাদ ও জনসমস্যা মানুষের কাছে পৌঁছে দিতে আগ্রহী স্থানীয় প্রতিবেদক প্রয়োজন।"
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.BENGALI,
                    topTag = "বিজ্ঞপ্তি · সম্পাদকীয় ডেস্ক",
                    loadingText = "আপনার এলাকার তথ্য যাচাই করা হচ্ছে...",
                    kicker = kicker,
                    subHeadline = "$subBn এলাকায় প্রতিবেদক প্রয়োজন",
                    fallbackHeadline = "আপনার $subBn এলাকায় প্রতিবেদক প্রয়োজন",
                    bodyText = bodyText,
                    highlights = Triple("প্রেস আইডি কার্ড", "দ্রুত সংবাদ প্রকাশ", "সম্পাদকীয় সহায়তা"),
                    ctaLabel = "এখনই আবেদন করুন",
                    swipeHint = "↑ পরবর্তী খবরের জন্য উপরে সোয়াইপ করুন",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subBn এলাকায় প্রতিবেদক প্রয়োজন - এখনই আবেদন করুন" else "স্থানীয় প্রতিবেদক প্রয়োজন - এখনই আবেদন করুন"
                )
            }

            Language.ODIA -> {
                val subOr = sub.ifEmpty { "ତହସିଲ" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "ଆପଣଙ୍କ ନିକଟସ୍ଥ $subOr · $dist ଜିଲ୍ଲା"
                    dist.isNotEmpty() -> "$dist ଜିଲ୍ଲା · ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ସୁଯୋଗ"
                    else -> "ଆଲଫା ନ୍ୟୁଜ୍ · ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ସୁଯୋଗ"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal ନିକଟସ୍ଥ $mandal $subOr ଅଞ୍ଚଳର ସ୍ଥାନୀୟ ଖବର ଓ ଜନସମସ୍ୟା ଲୋକଙ୍କ ନିକଟରେ ପହଞ୍ଚାଇବାକୁ ଆଗ୍ରହୀ ପ୍ରତିନିଧି ଆବଶ୍ୟକ।"
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist ଜିଲ୍ଲାର " else ""}$mandal $subOr ଅଞ୍ଚଳର ସ୍ଥାନୀୟ ଖବର ଓ ଜନସମସ୍ୟା ଲୋକଙ୍କ ନିକଟରେ ପହଞ୍ଚାଇବାକୁ ଆଗ୍ରହୀ ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ଆବଶ୍ୟକ।"
                    else ->
                        "ଆପଣଙ୍କ ଅଞ୍ଚଳର ସ୍ଥାନୀୟ ଖବର ଓ ଜନସମସ୍ୟା ଲୋକଙ୍କ ନିକଟରେ ପହଞ୍ଚାଇବାକୁ ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ଆବଶ୍ୟକ।"
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.ODIA,
                    topTag = "ବିଜ୍ଞପ୍ତି · ସମ୍ପାଦକୀୟ ଡେସ୍କ",
                    loadingText = "ଆପଣଙ୍କ ଅଞ୍ଚଳର ସୂଚନା ଯାଞ୍ଚ ହେଉଛି...",
                    kicker = kicker,
                    subHeadline = "$subOr ପାଇଁ ପ୍ରତିନିଧି ଆବଶ୍ୟକ",
                    fallbackHeadline = "ଆପଣଙ୍କ $subOr ପାଇଁ ପ୍ରତିନିଧି ଆବଶ୍ୟକ",
                    bodyText = bodyText,
                    highlights = Triple("ପ୍ରେସ୍ ଆଇଡି କାର୍ଡ", "ଦ୍ରୁତ ଖବର ପ୍ରକାଶନ", "ସମ୍ପାଦକୀୟ ସହଯୋଗ"),
                    ctaLabel = "ଏବେ ଆବେଦନ କରନ୍ତୁ",
                    swipeHint = "↑ ପରବର୍ତ୍ତୀ ଖବର ପାଇଁ ଉପରକୁ ସ୍ୱାଇପ୍ କରନ୍ତୁ",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subOr ପାଇଁ ପ୍ରତିନିଧି ଆବଶ୍ୟକ - ଏବେ ଆବେଦନ କରନ୍ତୁ" else "ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ଆବଶ୍ୟକ - ଏବେ ଆବେଦନ କରନ୍ତୁ"
                )
            }

            Language.ASSAMESE -> {
                val subAs = sub.ifEmpty { "মহকুমা" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "আপোনাৰ ওচৰৰ $subAs · $dist জিলা"
                    dist.isNotEmpty() -> "$dist জিলা · স্থানীয় সাংবাদিকৰ সুযোগ"
                    else -> "আলফা নিউজ · স্থানীয় সাংবাদিকৰ সুযোগ"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal ৰ ওচৰৰ $mandal $subAs অঞ্চলৰ স্থানীয় বাতৰি আৰু ৰাইজৰ সমস্যা প্ৰচাৰ কৰিবলৈ আগ্ৰহী সাংবাদিকৰ প্ৰয়োজন।"
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist জিলাৰ " else ""}$mandal $subAs অঞ্চলৰ স্থানীয় বাতৰি আৰু ৰাইজৰ সমস্যা প্ৰচাৰ কৰিবলৈ আগ্ৰহী স্থানীয় সাংবাদিকৰ প্ৰয়োজন।"
                    else ->
                        "আপোনাৰ অঞ্চলৰ স্থানীয় বাতৰি আৰু ৰাইজৰ সমস্যা প্ৰচাৰ কৰিবলৈ আগ্ৰহী স্থানীয় সাংবাদিকৰ প্ৰয়োজন।"
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.ASSAMESE,
                    topTag = "জাননী · সম্পাদকীয় ডেস্ক",
                    loadingText = "আপোনাৰ অঞ্চলৰ তথ্য পৰীক্ষা কৰা হৈছে...",
                    kicker = kicker,
                    subHeadline = "$subAs অঞ্চলত সাংবাদিকৰ প্ৰয়োজন",
                    fallbackHeadline = "আপোনাৰ $subAs অঞ্চলত সাংবাদিকৰ প্ৰয়োজন",
                    bodyText = bodyText,
                    highlights = Triple("প্ৰেছ আইডি কাৰ্ড", "দ্ৰুত বাতৰি প্ৰকাশ", "সম্পাদকীয় সহায়"),
                    ctaLabel = "এতিয়াই আবেদন কৰক",
                    swipeHint = "↑ পৰৱৰ্তী বাতৰিৰ বাবে ওপৰলৈ চুৱাইপ কৰক",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subAs অঞ্চলত সাংবাদিকৰ প্ৰয়োজন - এতিয়াই আবেদন কৰক" else "স্থানীয় সাংবাদিকৰ প্ৰয়োজন - এতিয়াই আবেদন কৰক"
                )
            }

            Language.URDU -> {
                val subUr = sub.ifEmpty { "تحصیل" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "آپ کی قریبی $subUr · ضلع $dist"
                    dist.isNotEmpty() -> "ضلع $dist · مقامی رپورٹر کا موقع"
                    else -> "الفا نیوز · مقامی رپورٹر کا موقع"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal کے قریب $mandal $subUr کی تازہ مقامی خبریں، عوامی مسائل اور ترقیاتی اپ ڈیٹس عوام تک پہنچانے کے لیے رپورٹر درکار ہے۔"
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "ضلع $dist کی " else ""}$mandal $subUr کی تازہ مقامی خبریں، عوامی مسائل اور ترقیاتی اپ ڈیٹس عوام تک پہنچانے کے لیے مقامی رپورٹر درکار ہے۔"
                    else ->
                        "آپ کے علاقے کی تازہ مقامی خبریں اور عوامی مسائل عوام تک پہنچانے کے لیے مقامی رپورٹرز درکار ہیں۔"
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.URDU,
                    topTag = "اعلان · ایڈیٹوریل ڈیسک",
                    loadingText = "آپ کے علاقے کی تفصیلات دیکھی جا رہی ہیں...",
                    kicker = kicker,
                    subHeadline = "$subUr کے لیے رپورٹر درکار ہے",
                    fallbackHeadline = "آپ کی $subUr کے لیے رپورٹر درکار ہے",
                    bodyText = bodyText,
                    highlights = Triple("پریس آئی ڈی کارڈ", "تیز خبر اشاعت", "ایڈیٹوریل تعاون"),
                    ctaLabel = "ابھی درخواست دیں",
                    swipeHint = "↑ اگلی خبر کے لیے اوپر سوائپ کریں",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal $subUr کے لیے رپورٹر درکار ہے - ابھی درخواست دیں" else "مقامی رپورٹر درکار ہے - ابھی درخواست دیں"
                )
            }

            Language.TELUGU -> {
                val subTe = sub.ifEmpty { "మండలం" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "మీ సమీప $subTe · $dist జిల్లా"
                    dist.isNotEmpty() -> "$dist జిల్లా · స్థానిక విలేకరి అవకాశం"
                    else -> "ఆల్ఫా న్యూస్ · స్థానిక విలేకరి అవకాశం"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "$ownMandal సమీపంలోని $mandal మండల పరిధిలో తాజా స్థానిక వార్తలు, ప్రజా సమస్యలు, అభివృద్ధి విశేషాలను ప్రజలకు చేరవేసేందుకు ఆసక్తి గల విలేకరి కావలెను."
                    mandal.isNotEmpty() ->
                        "${if (dist.isNotEmpty()) "$dist జిల్లా " else ""}$mandal మండల పరిధిలోని తాజా స్థానిక వార్తలు, ప్రజా సమస్యలు, అభివృద్ధి విశేషాలను ప్రజలకు చేరవేసేందుకు ఆసక్తి గల స్థానిక విలేకరి కావలెను."
                    else ->
                        "మీ ప్రాంతంలోని తాజా స్థానిక వార్తలు, ప్రజా సమస్యలు, అభివృద్ధి విశేషాలను ప్రజలకు చేరవేసేందుకు ఆసక్తి గల స్థానిక విలేకరులు కావలెను."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.TELUGU,
                    topTag = "ప్రకటన · ఎడిటోరియల్ డెస్క్",
                    loadingText = "మీ ప్రాంత వివరాలను పరిశీలిస్తోంది...",
                    kicker = kicker,
                    subHeadline = "మండలానికి విలేకరి కావలెను",
                    fallbackHeadline = "మీ మండలానికి విలేకరి కావలెను",
                    bodyText = bodyText,
                    highlights = Triple("ప్రెస్ ఐడీ కార్డ్", "వేగవంతమైన వార్తా ప్రచురణ", "ఎడిటోరియల్ సహకారం"),
                    ctaLabel = "ఇప్పుడే అప్లై చేయండి",
                    swipeHint = "↑ తదుపరి వార్త కోసం పైకి స్వైప్ చేయండి",
                    contentDescription = if (mandal.isNotEmpty()) "$mandal మండలానికి విలేకరి కావలెను - ఇప్పుడే అప్లై చేయండి" else "మండలాల వారీగా విలేకరులు కావలెను - ఇప్పుడే అప్లై చేయండి"
                )
            }

            else -> {
                val subEn = sub.ifEmpty { "Area" }
                val kicker = when {
                    isNeighbor && dist.isNotEmpty() -> "Nearby $subEn · $dist District"
                    dist.isNotEmpty() -> "$dist District · Local Reporter Opening"
                    else -> "Alfa News · Local Reporter Opening"
                }
                val bodyText = when {
                    mandal.isNotEmpty() && isNeighbor && ownMandal.isNotEmpty() ->
                        "We are looking for a dedicated reporter to cover breaking local news, civic issues, and community updates across nearby $mandal $subEn (near $ownMandal)."
                    mandal.isNotEmpty() ->
                        "We are looking for a dedicated local reporter to cover breaking local news, civic issues, and community updates across $mandal $subEn${if (dist.isNotEmpty()) ", $dist district" else ""}."
                    else ->
                        "We are looking for dedicated local reporters to cover breaking local news, civic issues, and community updates in your area."
                }
                RecruitmentAdLocalizedCopy(
                    lang = Language.ENGLISH,
                    topTag = "Announcement · Editorial Desk",
                    loadingText = "Checking local openings in your area...",
                    kicker = kicker,
                    subHeadline = "Reporter Wanted for $subEn",
                    fallbackHeadline = "Local Reporters Wanted in Your Area",
                    bodyText = bodyText,
                    highlights = Triple("Press ID Card", "Fast News Publishing", "Editorial Support"),
                    ctaLabel = "Apply Now",
                    swipeHint = "↑ Swipe up for next story",
                    contentDescription = if (mandal.isNotEmpty()) "Reporter wanted for $mandal $subEn - Apply Now" else "Local reporters wanted - Apply Now"
                )
            }
        }
    }
}
