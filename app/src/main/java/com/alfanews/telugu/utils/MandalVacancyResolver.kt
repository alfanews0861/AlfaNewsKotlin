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

            Language.ENGLISH -> {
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
        }
    }
}
