package com.alfanews.telugu.utils

import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.NewsPost
import kotlin.math.*

/**
 * Alfa News Android Pan-India Edition Registry (36 States & UTs × 13 Languages × 13 Collections)
 *
 * Strict State-Bound Languages (Zero Cross-State Mixing):
 * - AP, TS                         -> te, en       -> "news" (UNTOUCHED for 98,000+ legacy docs & older APKs)
 * - UP, UK, HP, RJ, MP, CG, HR,
 *   BR, JH, DL, CH                 -> hi, en       -> "news_hi" (or "news_en")
 * - PB                             -> pa, hi, en   -> "news_pa" (or "news_hi" / "news_en")
 * - GJ, DN                         -> gu, hi, en   -> "news_gu"
 * - TN, PY                         -> ta, en       -> "news_ta"
 * - KA                             -> kn, en       -> "news_kn"
 * - KL, LD                         -> ml, en       -> "news_ml"
 * - MH                             -> mr, hi, en   -> "news_mr"
 * - WB, TR                         -> bn, en       -> "news_bn"
 * - OD                             -> or, en       -> "news_or"
 * - AS                             -> as, bn, en   -> "news_as"
 * - JK                             -> ur, hi, en   -> "news_ur" (RTL support)
 * - GA, MN, AR, ML, MZ, NL, SK,
 *   LA, AN                         -> en, hi       -> "news_en"
 */
enum class StateCode(val code: String, val isUnionTerritory: Boolean = false, val region: String = "NORTH") {
    // South
    AP("AP", false, "SOUTH"),
    TS("TS", false, "SOUTH"),
    TN("TN", false, "SOUTH"),
    KA("KA", false, "SOUTH"),
    KL("KL", false, "SOUTH"),
    // West & Central
    MH("MH", false, "WEST"),
    GJ("GJ", false, "WEST"),
    GA("GA", false, "WEST"),
    RJ("RJ", false, "NORTH"),
    MP("MP", false, "WEST"),
    CG("CG", false, "WEST"),
    // North
    UP("UP", false, "NORTH"),
    UK("UK", false, "NORTH"),
    HP("HP", false, "NORTH"),
    PB("PB", false, "NORTH"),
    HR("HR", false, "NORTH"),
    // East
    BR("BR", false, "EAST"),
    JH("JH", false, "EAST"),
    WB("WB", false, "EAST"),
    OD("OD", false, "EAST"),
    // North-East
    AS("AS", false, "NORTHEAST"),
    TR("TR", false, "NORTHEAST"),
    MN("MN", false, "NORTHEAST"),
    AR("AR", false, "NORTHEAST"),
    ML("ML", false, "NORTHEAST"),
    MZ("MZ", false, "NORTHEAST"),
    NL("NL", false, "NORTHEAST"),
    SK("SK", false, "NORTHEAST"),
    // Union Territories (8)
    DL("DL", true, "UT"),
    JK("JK", true, "UT"),
    LA("LA", true, "UT"),
    CH("CH", true, "UT"),
    PY("PY", true, "UT"),
    DN("DN", true, "UT"),
    AN("AN", true, "UT"),
    LD("LD", true, "UT");

    companion object {
        fun fromCode(raw: String?): StateCode? {
            if (raw.isNullOrBlank()) return null
            return when (val clean = raw.trim().uppercase()) {
                "TG" -> TS
                "UT", "UA" -> UK
                "OR" -> OD
                "CT" -> CG
                "DD", "DNHDD", "DNH" -> DN
                else -> entries.firstOrNull { it.code == clean }
            }
        }
    }
}

data class EditionConfig(
    val stateCode: StateCode,
    val nameEn: String,
    val nameNative: String,
    val primaryLanguage: Language,
    val supportedLanguages: List<Language>,
    val defaultCollection: String,
    val stateAliases: List<String>,
    val subDistrictLabel: String,
    val subDistrictLabelEn: String,
    val districts: List<String>
)

private data class StateCentroid(
    val code: StateCode,
    val lat: Double,
    val lon: Double,
    val radiusKm: Double
)

object EditionRegistry {

    /**
     * Pan-India ambiguous district names that exist in multiple states.
     * NEVER resolve these to a single state without an explicit stateCode!
     */
    val AMBIGUOUS_DISTRICTS: Set<String> = setOf(
        "hamirpur",    // UP & HP
        "bilaspur",    // HP & CG
        "balrampur",   // UP & CG
        "pratapgarh",  // UP & RJ
        "bijapur",     // CG & KA
        "aurangabad",  // BR & MH
        "lakhimpur",   // AS & UP
        "raigarh"      // CG & MH
    )

    // ── Existing 7 Expansion States (UNTOUCHED districts) ─────────────────────
    val UP_DISTRICTS: List<String> = listOf(
        "Agra", "Aligarh", "Ambedkar Nagar", "Amethi", "Amroha", "Auraiya", "Ayodhya", "Azamgarh",
        "Baghpat", "Bahraich", "Ballia", "Balrampur", "Banda", "Barabanki", "Bareilly", "Basti",
        "Bhadohi", "Bijnor", "Budaun", "Bulandshahr", "Chandauli", "Chitrakoot", "Deoria", "Etah",
        "Etawah", "Farrukhabad", "Fatehpur", "Firozabad", "Gautam Buddha Nagar", "Ghaziabad", "Ghazipur",
        "Gonda", "Gorakhpur", "Hamirpur", "Hapur", "Hardoi", "Hathras", "Jalaun", "Jaunpur", "Jhansi",
        "Kannauj", "Kanpur Dehat", "Kanpur Nagar", "Kasganj", "Kaushambi", "Kushinagar", "Lakhimpur Kheri",
        "Lalitpur", "Lucknow", "Maharajganj", "Mahoba", "Mainpuri", "Mathura", "Mau", "Meerut", "Mirzapur",
        "Moradabad", "Muzaffarnagar", "Pilibhit", "Pratapgarh", "Prayagraj", "Raebareli", "Rampur",
        "Saharanpur", "Sambhal", "Sant Kabir Nagar", "Shahjahanpur", "Shamli", "Shravasti", "Siddharthnagar",
        "Sitapur", "Sonbhadra", "Sultanpur", "Unnao", "Varanasi"
    )

    val PB_DISTRICTS: List<String> = listOf(
        "Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib", "Fazilka", "Ferozepur",
        "Gurdaspur", "Hoshiarpur", "Jalandhar", "Kapurthala", "Ludhiana", "Malerkotla", "Mansa",
        "Moga", "Pathankot", "Patiala", "Rupnagar", "Sahibzada Ajit Singh Nagar", "Sangrur",
        "Shahid Bhagat Singh Nagar", "Sri Muktsar Sahib", "Tarn Taran"
    )

    val UK_DISTRICTS: List<String> = listOf(
        "Almora", "Bageshwar", "Chamoli", "Champawat", "Dehradun", "Haridwar", "Nainital",
        "Pauri Garhwal", "Pithoragarh", "Rudraprayag", "Tehri Garhwal", "Udham Singh Nagar", "Uttarkashi"
    )

    val GA_DISTRICTS: List<String> = listOf("North Goa", "South Goa")

    val MN_DISTRICTS: List<String> = listOf(
        "Bishnupur", "Chandel", "Churachandpur", "Imphal East", "Imphal West", "Jiribam", "Kakching",
        "Kamjong", "Kangpokpi", "Noney", "Pherzawl", "Senapati", "Tamenglong", "Tengnoupal", "Thoubal", "Ukhrul"
    )

    val HP_DISTRICTS: List<String> = listOf(
        "Bilaspur", "Chamba", "Hamirpur", "Kangra", "Kinnaur", "Kullu",
        "Lahaul and Spiti", "Mandi", "Shimla", "Sirmaur", "Solan", "Una"
    )

    val GJ_DISTRICTS: List<String> = listOf(
        "Ahmedabad", "Amreli", "Anand", "Aravalli", "Banaskantha", "Bharuch", "Bhavnagar", "Botad",
        "Chhota Udaipur", "Dahod", "Dang", "Devbhoomi Dwarka", "Gandhinagar", "Gir Somnath", "Jamnagar",
        "Junagadh", "Kheda", "Kutch", "Mahisagar", "Mehsana", "Morbi", "Narmada", "Navsari", "Panchmahal",
        "Patan", "Porbandar", "Rajkot", "Sabarkantha", "Surat", "Surendranagar", "Tapi", "Vadodara", "Valsad"
    )

    // ── New 27 States & UTs ───────────────────────────────────────────────────
    val TN_DISTRICTS: List<String> = listOf(
        "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri", "Dindigul",
        "Erode", "Kallakurichi", "Kancheepuram", "Kanniyakumari", "Karur", "Krishnagiri", "Madurai",
        "Mayiladuthurai", "Nagapattinam", "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai",
        "Ramanathapuram", "Ranipet", "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni",
        "Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tirupathur", "Tiruppur", "Tiruvallur",
        "Tiruvannamalai", "Tiruvarur", "Vellore", "Viluppuram", "Virudhunagar"
    )

    val KA_DISTRICTS: List<String> = listOf(
        "Bagalkot", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban", "Bidar",
        "Chamarajanagar", "Chikkaballapur", "Chikkamagaluru", "Chitradurga", "Dakshina Kannada",
        "Davanagere", "Dharwad", "Gadag", "Hassan", "Haveri", "Kalaburagi", "Kodagu", "Kolar",
        "Koppal", "Mandya", "Mysuru", "Raichur", "Ramanagara", "Shivamogga", "Tumakuru", "Udupi",
        "Uttara Kannada", "Vijayanagara", "Vijayapura", "Yadgir"
    )

    val KL_DISTRICTS: List<String> = listOf(
        "Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam", "Kottayam",
        "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta", "Thiruvananthapuram", "Thrissur", "Wayanad"
    )

    val MH_DISTRICTS: List<String> = listOf(
        "Ahmednagar", "Akola", "Amravati", "Beed", "Bhandara", "Buldhana", "Chandrapur", "Chhatrapati Sambhajinagar",
        "Dharashiv", "Dhule", "Gadchiroli", "Gondia", "Hingoli", "Jalgaon", "Jalna", "Kolhapur", "Latur",
        "Mumbai City", "Mumbai Suburban", "Nagpur", "Nanded", "Nandurbar", "Nashik", "Palghar", "Parbhani",
        "Pune", "Raigad", "Ratnagiri", "Sangli", "Satara", "Sindhudurg", "Solapur", "Thane", "Wardha",
        "Washim", "Yavatmal"
    )

    val RJ_DISTRICTS: List<String> = listOf(
        "Ajmer", "Alwar", "Banswara", "Baran", "Barmer", "Bharatpur", "Bhilwara", "Bikaner", "Bundi",
        "Chittorgarh", "Churu", "Dausa", "Dholpur", "Dungarpur", "Hanumangarh", "Jaipur", "Jaisalmer",
        "Jalore", "Jhalawar", "Jhunjhunu", "Jodhpur", "Karauli", "Kota", "Nagaur", "Pali", "Pratapgarh",
        "Rajsamand", "Sawai Madhopur", "Sikar", "Sirohi", "Sri Ganganagar", "Tonk", "Udaipur"
    )

    val MP_DISTRICTS: List<String> = listOf(
        "Agar Malwa", "Alirajpur", "Anuppur", "Ashoknagar", "Balaghat", "Barwani", "Betul", "Bhind",
        "Bhopal", "Burhanpur", "Chhatarpur", "Chhindwara", "Damoh", "Datia", "Dewas", "Dhar", "Dindori",
        "Guna", "Gwalior", "Harda", "Indore", "Jabalpur", "Jhabua", "Katni", "Khandwa", "Khargone",
        "Maihar", "Mandla", "Mandsaur", "Mauganj", "Morena", "Narmadapuram", "Narsinghpur", "Neemuch",
        "Niwari", "Pandhurna", "Panna", "Raisen", "Rajgarh", "Ratlam", "Rewa", "Sagar", "Satna", "Sehore",
        "Seoni", "Shahdol", "Shajapur", "Sheopur", "Shivpuri", "Sidhi", "Singrauli", "Tikamgarh", "Ujjain",
        "Umaria", "Vidisha"
    )

    val CG_DISTRICTS: List<String> = listOf(
        "Balod", "Baloda Bazar", "Balrampur", "Bastar", "Bemetara", "Bijapur", "Bilaspur", "Dantewada",
        "Dhamtari", "Durg", "Gariaband", "Gaurela-Pendra-Marwahi", "Janjgir-Champa", "Jashpur", "Kabirdham",
        "Kanker", "Khairagarh-Chhuikhadan-Gandai", "Kondagaon", "Korba", "Korea", "Mahasamund",
        "Manendragarh-Chirmiri-Bharatpur", "Mohla-Manpur-Ambagarh Chowki", "Mungeli", "Narayanpur",
        "Raigarh", "Raipur", "Rajnandgaon", "Sakti", "Sarangarh-Bilaigarh", "Sukma", "Surajpur", "Surguja"
    )

    val HR_DISTRICTS: List<String> = listOf(
        "Ambala", "Bhiwani", "Charkhi Dadri", "Faridabad", "Fatehabad", "Gurugram", "Hisar", "Jhajjar",
        "Jind", "Kaithal", "Karnal", "Kurukshetra", "Mahendragarh", "Nuh", "Palwal", "Panchkula",
        "Panipat", "Rewari", "Rohtak", "Sirsa", "Sonipat", "Yamunanagar"
    )

    val BR_DISTRICTS: List<String> = listOf(
        "Araria", "Arwal", "Aurangabad", "Banka", "Begusarai", "Bhagalpur", "Bhojpur", "Buxar",
        "Darbhanga", "East Champaran", "Gaya", "Gopalganj", "Jamui", "Jehanabad", "Kaimur", "Katihar",
        "Khagaria", "Kishanganj", "Lakhisarai", "Madhepura", "Madhubani", "Munger", "Muzaffarpur",
        "Nalanda", "Nawada", "Patna", "Purnia", "Rohtas", "Saharsa", "Samastipur", "Saran", "Sheikhpura",
        "Sheohar", "Sitamarhi", "Siwan", "Supaul", "Vaishali", "West Champaran"
    )

    val JH_DISTRICTS: List<String> = listOf(
        "Bokaro", "Chatra", "Deoghar", "Dhanbad", "Dumka", "East Singhbhum", "Garhwa", "Giridih", "Godda",
        "Gumla", "Hazaribagh", "Jamtara", "Khunti", "Koderma", "Latehar", "Lohardaga", "Pakur", "Palamu",
        "Ramgarh", "Ranchi", "Sahibganj", "Seraikela Kharsawan", "Simdega", "West Singhbhum"
    )

    val WB_DISTRICTS: List<String> = listOf(
        "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur", "Darjeeling", "Hooghly",
        "Howrah", "Jalpaiguri", "Jhargram", "Kalimpong", "Kolkata", "Malda", "Murshidabad", "Nadia",
        "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur", "Purba Bardhaman", "Purba Medinipur",
        "Purulia", "South 24 Parganas", "Uttar Dinajpur"
    )

    val OD_DISTRICTS: List<String> = listOf(
        "Angul", "Balangir", "Balasore", "Bargarh", "Bhadrak", "Boudh", "Cuttack", "Deogarh", "Dhenkanal",
        "Gajapati", "Ganjam", "Jagatsinghpur", "Jajpur", "Jharsuguda", "Kalahandi", "Kandhamal", "Kendrapara",
        "Kendujhar", "Khordha", "Koraput", "Malkangiri", "Mayurbhanj", "Nabarangpur", "Nayagarh", "Nuapada",
        "Puri", "Rayagada", "Sambalpur", "Subarnapur", "Sundargarh"
    )

    val AS_DISTRICTS: List<String> = listOf(
        "Bajali", "Baksa", "Barpeta", "Biswanath", "Bongaigaon", "Cachar", "Charaideo", "Chirang", "Darrang",
        "Dhemaji", "Dhubri", "Dibrugarh", "Dima Hasao", "Goalpara", "Golaghat", "Hailakandi", "Hojai",
        "Jorhat", "Kamrup", "Kamrup Metropolitan", "Karbi Anglong", "Karimganj", "Kokrajhar", "Lakhimpur",
        "Majuli", "Morigaon", "Nagaon", "Nalbari", "Sivasagar", "Sonitpur", "South Salmara-Mankachar",
        "Tamulpur", "Tinsukia", "Udalguri", "West Karbi Anglong"
    )

    val TR_DISTRICTS: List<String> = listOf(
        "Dhalai", "Gomati", "Khowai", "North Tripura", "Sepahijala", "South Tripura", "Unakoti", "West Tripura"
    )

    val AR_DISTRICTS: List<String> = listOf(
        "Anjaw", "Changlang", "Dibang Valley", "East Kameng", "East Siang", "Itanagar Capital Complex", "Kamle", "Kra Daadi",
        "Kurung Kumey", "Lepa Rada", "Lohit", "Longding", "Lower Dibang Valley", "Lower Siang",
        "Lower Subansiri", "Namsai", "Pakke Kessang", "Papum Pare", "Shi Yomi", "Siang", "Tawang",
        "Tirap", "Upper Siang", "Upper Subansiri", "West Kameng", "West Siang"
    )

    val ML_DISTRICTS: List<String> = listOf(
        "East Garo Hills", "East Jaintia Hills", "East Khasi Hills", "Eastern West Khasi Hills",
        "North Garo Hills", "Ri Bhoi", "South Garo Hills", "South West Garo Hills",
        "South West Khasi Hills", "West Garo Hills", "West Jaintia Hills", "West Khasi Hills"
    )

    val MZ_DISTRICTS: List<String> = listOf(
        "Aizawl", "Champhai", "Hnahthial", "Khawzawl", "Kolasib", "Lawngtlai", "Lunglei",
        "Mamit", "Saiha", "Saitual", "Serchhip"
    )

    val NL_DISTRICTS: List<String> = listOf(
        "Chumoukedima", "Dimapur", "Kiphire", "Kohima", "Longleng", "Mokokchung", "Mon", "Niuland",
        "Noklak", "Peren", "Phek", "Shamator", "Tseminyu", "Tuensang", "Wokha", "Zunheboto"
    )

    val SK_DISTRICTS: List<String> = listOf(
        "Gangtok", "Gyalshing", "Mangan", "Namchi", "Pakyong", "Soreng"
    )

    val DL_DISTRICTS: List<String> = listOf(
        "Central Delhi", "East Delhi", "New Delhi", "North Delhi", "North East Delhi", "North West Delhi",
        "Shahdara", "South Delhi", "South East Delhi", "South West Delhi", "West Delhi"
    )

    val JK_DISTRICTS: List<String> = listOf(
        "Anantnag", "Bandipora", "Baramulla", "Budgam", "Doda", "Ganderbal", "Jammu", "Kathua",
        "Kishtwar", "Kulgam", "Kupwara", "Poonch", "Pulwama", "Rajouri", "Ramban", "Reasi", "Samba",
        "Shopian", "Srinagar", "Udhampur"
    )

    val LA_DISTRICTS: List<String> = listOf("Kargil", "Leh")
    val CH_DISTRICTS: List<String> = listOf("Chandigarh")
    val PY_DISTRICTS: List<String> = listOf("Karaikal", "Mahe", "Puducherry", "Yanam")
    val DN_DISTRICTS: List<String> = listOf("Dadra and Nagar Haveli", "Daman", "Diu")
    val AN_DISTRICTS: List<String> = listOf("Nicobar", "North and Middle Andaman", "South Andaman")
    val LD_DISTRICTS: List<String> = listOf("Lakshadweep")

    val EDITIONS: Map<StateCode, EditionConfig> = mapOf(
        StateCode.AP to EditionConfig(
            stateCode = StateCode.AP, nameEn = "Andhra Pradesh", nameNative = "ఆంధ్రప్రదేశ్",
            primaryLanguage = Language.TELUGU, supportedLanguages = listOf(Language.TELUGU, Language.ENGLISH),
            defaultCollection = "news",
            stateAliases = listOf("AP", "Andhra Pradesh", "AndhraPradesh", "Andhra", "ఆంధ్రప్రదేశ్", "ఆంధ్ర ప్రదేశ్", "ఆంధ్ర"),
            subDistrictLabel = "మండలం", subDistrictLabelEn = "Mandal", districts = Constants.AP_DISTRICTS
        ),
        StateCode.TS to EditionConfig(
            stateCode = StateCode.TS, nameEn = "Telangana", nameNative = "తెలంగాణ",
            primaryLanguage = Language.TELUGU, supportedLanguages = listOf(Language.TELUGU, Language.ENGLISH),
            defaultCollection = "news",
            stateAliases = listOf("TS", "TG", "Telangana", "Telangana State", "తెలంగాణ", "తెలంగాణా"),
            subDistrictLabel = "మండలం", subDistrictLabelEn = "Mandal", districts = Constants.TS_DISTRICTS
        ),
        StateCode.TN to EditionConfig(
            stateCode = StateCode.TN, nameEn = "Tamil Nadu", nameNative = "தமிழ்நாடு",
            primaryLanguage = Language.TAMIL, supportedLanguages = listOf(Language.TAMIL, Language.ENGLISH),
            defaultCollection = "news_ta",
            stateAliases = listOf("TN", "Tamil Nadu", "TamilNadu", "தமிழ்நாடு", "தமிழகம்"),
            subDistrictLabel = "வட்டம்", subDistrictLabelEn = "Taluk", districts = TN_DISTRICTS
        ),
        StateCode.KA to EditionConfig(
            stateCode = StateCode.KA, nameEn = "Karnataka", nameNative = "ಕರ್ನಾಟಕ",
            primaryLanguage = Language.KANNADA, supportedLanguages = listOf(Language.KANNADA, Language.ENGLISH),
            defaultCollection = "news_kn",
            stateAliases = listOf("KA", "Karnataka", "ಕರ್ನಾಟಕ"),
            subDistrictLabel = "ತಾಲೂಕು", subDistrictLabelEn = "Taluk", districts = KA_DISTRICTS
        ),
        StateCode.KL to EditionConfig(
            stateCode = StateCode.KL, nameEn = "Kerala", nameNative = "കേരളം",
            primaryLanguage = Language.MALAYALAM, supportedLanguages = listOf(Language.MALAYALAM, Language.ENGLISH),
            defaultCollection = "news_ml",
            stateAliases = listOf("KL", "Kerala", "കേരളം", "കേരള"),
            subDistrictLabel = "താലൂക്ക്", subDistrictLabelEn = "Taluk", districts = KL_DISTRICTS
        ),
        StateCode.MH to EditionConfig(
            stateCode = StateCode.MH, nameEn = "Maharashtra", nameNative = "महाराष्ट्र",
            primaryLanguage = Language.MARATHI, supportedLanguages = listOf(Language.MARATHI, Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_mr",
            stateAliases = listOf("MH", "Maharashtra", "महाराष्ट्र"),
            subDistrictLabel = "तालुका", subDistrictLabelEn = "Taluka", districts = MH_DISTRICTS
        ),
        StateCode.GJ to EditionConfig(
            stateCode = StateCode.GJ, nameEn = "Gujarat", nameNative = "ગુજરાત",
            primaryLanguage = Language.GUJARATI, supportedLanguages = listOf(Language.GUJARATI, Language.ENGLISH),
            defaultCollection = "news_gu",
            stateAliases = listOf("GJ", "Gujarat", "ગુજરાત", "गुजरात"),
            subDistrictLabel = "તાલુકા", subDistrictLabelEn = "Taluka", districts = GJ_DISTRICTS
        ),
        StateCode.GA to EditionConfig(
            stateCode = StateCode.GA, nameEn = "Goa", nameNative = "Goa",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.MARATHI, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("GA", "Goa", "गोवा"),
            subDistrictLabel = "Taluka", subDistrictLabelEn = "Taluka", districts = GA_DISTRICTS
        ),
        StateCode.RJ to EditionConfig(
            stateCode = StateCode.RJ, nameEn = "Rajasthan", nameNative = "राजस्थान",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("RJ", "Rajasthan", "राजस्थान"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = RJ_DISTRICTS
        ),
        StateCode.MP to EditionConfig(
            stateCode = StateCode.MP, nameEn = "Madhya Pradesh", nameNative = "मध्य प्रदेश",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("MP", "Madhya Pradesh", "मध्य प्रदेश", "मध्यप्रदेश"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = MP_DISTRICTS
        ),
        StateCode.CG to EditionConfig(
            stateCode = StateCode.CG, nameEn = "Chhattisgarh", nameNative = "छत्तीसगढ़",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("CG", "CT", "Chhattisgarh", "छत्तीसगढ़"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = CG_DISTRICTS
        ),
        StateCode.UP to EditionConfig(
            stateCode = StateCode.UP, nameEn = "Uttar Pradesh", nameNative = "उत्तर प्रदेश",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("UP", "Uttar Pradesh", "उत्तर प्रदेश", "यूपी"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = UP_DISTRICTS
        ),
        StateCode.UK to EditionConfig(
            stateCode = StateCode.UK, nameEn = "Uttarakhand", nameNative = "उत्तराखंड",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("UK", "UT", "Uttarakhand", "उत्तराखंड", "उत्तराखण्ड"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = UK_DISTRICTS
        ),
        StateCode.HP to EditionConfig(
            stateCode = StateCode.HP, nameEn = "Himachal Pradesh", nameNative = "हिमाचल प्रदेश",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("HP", "Himachal Pradesh", "Himachal", "हिमाचल प्रदेश", "हिमाचल"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = HP_DISTRICTS
        ),
        StateCode.PB to EditionConfig(
            stateCode = StateCode.PB, nameEn = "Punjab", nameNative = "ਪੰਜਾਬ",
            primaryLanguage = Language.PUNJABI, supportedLanguages = listOf(Language.PUNJABI, Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_pa",
            stateAliases = listOf("PB", "Punjab", "ਪੰਜਾਬ", "पंजाब"),
            subDistrictLabel = "ਤਹਿਸੀਲ", subDistrictLabelEn = "Tehsil", districts = PB_DISTRICTS
        ),
        StateCode.HR to EditionConfig(
            stateCode = StateCode.HR, nameEn = "Haryana", nameNative = "हरियाणा",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("HR", "Haryana", "हरियाणा"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Tehsil", districts = HR_DISTRICTS
        ),
        StateCode.BR to EditionConfig(
            stateCode = StateCode.BR, nameEn = "Bihar", nameNative = "बिहार",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.URDU, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("BR", "Bihar", "बिहार"),
            subDistrictLabel = "प्रखंड", subDistrictLabelEn = "Block", districts = BR_DISTRICTS
        ),
        StateCode.JH to EditionConfig(
            stateCode = StateCode.JH, nameEn = "Jharkhand", nameNative = "झारखंड",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("JH", "Jharkhand", "झारखंड", "झारखण्ड"),
            subDistrictLabel = "प्रखंड", subDistrictLabelEn = "Block", districts = JH_DISTRICTS
        ),
        StateCode.WB to EditionConfig(
            stateCode = StateCode.WB, nameEn = "West Bengal", nameNative = "পশ্চিমবঙ্গ",
            primaryLanguage = Language.BENGALI, supportedLanguages = listOf(Language.BENGALI, Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_bn",
            stateAliases = listOf("WB", "West Bengal", "পশ্চিমবঙ্গ", "पश्चिम बंगाल"),
            subDistrictLabel = "ব্লক", subDistrictLabelEn = "Block", districts = WB_DISTRICTS
        ),
        StateCode.OD to EditionConfig(
            stateCode = StateCode.OD, nameEn = "Odisha", nameNative = "ଓଡ଼ିଶା",
            primaryLanguage = Language.ODIA, supportedLanguages = listOf(Language.ODIA, Language.ENGLISH),
            defaultCollection = "news_or",
            stateAliases = listOf("OD", "OR", "Odisha", "Orissa", "ଓଡ଼ିଶା"),
            subDistrictLabel = "ତହସିଲ", subDistrictLabelEn = "Tehsil", districts = OD_DISTRICTS
        ),
        StateCode.AS to EditionConfig(
            stateCode = StateCode.AS, nameEn = "Assam", nameNative = "অসম",
            primaryLanguage = Language.ASSAMESE, supportedLanguages = listOf(Language.ASSAMESE, Language.BENGALI, Language.ENGLISH),
            defaultCollection = "news_as",
            stateAliases = listOf("AS", "Assam", "অসম", "आसाम"),
            subDistrictLabel = "চক্ৰ", subDistrictLabelEn = "Circle", districts = AS_DISTRICTS
        ),
        StateCode.TR to EditionConfig(
            stateCode = StateCode.TR, nameEn = "Tripura", nameNative = "ত্রিপুরা",
            primaryLanguage = Language.BENGALI, supportedLanguages = listOf(Language.BENGALI, Language.ENGLISH),
            defaultCollection = "news_bn",
            stateAliases = listOf("TR", "Tripura", "ত্রিপুরা"),
            subDistrictLabel = "মহকুমা", subDistrictLabelEn = "Sub-Division", districts = TR_DISTRICTS
        ),
        StateCode.MN to EditionConfig(
            stateCode = StateCode.MN, nameEn = "Manipur", nameNative = "Manipur",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("MN", "Manipur", "मणिपुर"),
            subDistrictLabel = "Sub-Division", subDistrictLabelEn = "Sub-Division", districts = MN_DISTRICTS
        ),
        StateCode.AR to EditionConfig(
            stateCode = StateCode.AR, nameEn = "Arunachal Pradesh", nameNative = "Arunachal Pradesh",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("AR", "Arunachal Pradesh", "Arunachal", "अरुणाचल प्रदेश"),
            subDistrictLabel = "Circle", subDistrictLabelEn = "Circle", districts = AR_DISTRICTS
        ),
        StateCode.ML to EditionConfig(
            stateCode = StateCode.ML, nameEn = "Meghalaya", nameNative = "Meghalaya",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("ML", "Meghalaya", "मेघालय"),
            subDistrictLabel = "Block", subDistrictLabelEn = "Block", districts = ML_DISTRICTS
        ),
        StateCode.MZ to EditionConfig(
            stateCode = StateCode.MZ, nameEn = "Mizoram", nameNative = "Mizoram",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("MZ", "Mizoram", "मिजोरम"),
            subDistrictLabel = "Sub-Division", subDistrictLabelEn = "Sub-Division", districts = MZ_DISTRICTS
        ),
        StateCode.NL to EditionConfig(
            stateCode = StateCode.NL, nameEn = "Nagaland", nameNative = "Nagaland",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("NL", "Nagaland", "नागालैंड"),
            subDistrictLabel = "Circle", subDistrictLabelEn = "Circle", districts = NL_DISTRICTS
        ),
        StateCode.SK to EditionConfig(
            stateCode = StateCode.SK, nameEn = "Sikkim", nameNative = "Sikkim",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI),
            defaultCollection = "news_en",
            stateAliases = listOf("SK", "Sikkim", "सिक्किम"),
            subDistrictLabel = "Sub-Division", subDistrictLabelEn = "Sub-Division", districts = SK_DISTRICTS
        ),
        // Union Territories
        StateCode.DL to EditionConfig(
            stateCode = StateCode.DL, nameEn = "Delhi", nameNative = "दिल्ली",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.ENGLISH, Language.URDU, Language.PUNJABI),
            defaultCollection = "news_hi",
            stateAliases = listOf("DL", "Delhi", "New Delhi", "NCT of Delhi", "दिल्ली", "नई दिल्ली"),
            subDistrictLabel = "तहसील", subDistrictLabelEn = "Sub-Division", districts = DL_DISTRICTS
        ),
        StateCode.JK to EditionConfig(
            stateCode = StateCode.JK, nameEn = "Jammu and Kashmir", nameNative = "جموں و کشمیر",
            primaryLanguage = Language.URDU, supportedLanguages = listOf(Language.URDU, Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_ur",
            stateAliases = listOf("JK", "Jammu and Kashmir", "Jammu & Kashmir", "J&K", "जम्मू और कश्मीर", "جموں و کشمیر"),
            subDistrictLabel = "تحصیل", subDistrictLabelEn = "Tehsil", districts = JK_DISTRICTS
        ),
        StateCode.LA to EditionConfig(
            stateCode = StateCode.LA, nameEn = "Ladakh", nameNative = "Ladakh",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI, Language.URDU),
            defaultCollection = "news_en",
            stateAliases = listOf("LA", "Ladakh", "लद्दाख", "لداخ"),
            subDistrictLabel = "Tehsil", subDistrictLabelEn = "Tehsil", districts = LA_DISTRICTS
        ),
        StateCode.CH to EditionConfig(
            stateCode = StateCode.CH, nameEn = "Chandigarh", nameNative = "चंडीगढ़",
            primaryLanguage = Language.HINDI, supportedLanguages = listOf(Language.HINDI, Language.PUNJABI, Language.ENGLISH),
            defaultCollection = "news_hi",
            stateAliases = listOf("CH", "Chandigarh", "चंडीगढ़", "ਚੰਡੀਗੜ੍ਹ"),
            subDistrictLabel = "सेक्टर", subDistrictLabelEn = "Sub-Division", districts = CH_DISTRICTS
        ),
        StateCode.PY to EditionConfig(
            stateCode = StateCode.PY, nameEn = "Puducherry", nameNative = "புதுச்சேரி",
            primaryLanguage = Language.TAMIL, supportedLanguages = listOf(Language.TAMIL, Language.ENGLISH),
            defaultCollection = "news_ta",
            stateAliases = listOf("PY", "Puducherry", "Pondicherry", "புதுச்சேரி"),
            subDistrictLabel = "வட்டம்", subDistrictLabelEn = "Taluk", districts = PY_DISTRICTS
        ),
        StateCode.DN to EditionConfig(
            stateCode = StateCode.DN, nameEn = "Dadra & Nagar Haveli and Daman & Diu", nameNative = "દાદરા અને નગર હવેલી",
            primaryLanguage = Language.GUJARATI, supportedLanguages = listOf(Language.GUJARATI, Language.HINDI, Language.ENGLISH),
            defaultCollection = "news_gu",
            stateAliases = listOf("DN", "DD", "DNHDD", "Daman and Diu", "Dadra and Nagar Haveli", "દાદરા અને નગર હવેલી"),
            subDistrictLabel = "તાલુકા", subDistrictLabelEn = "Taluka", districts = DN_DISTRICTS
        ),
        StateCode.AN to EditionConfig(
            stateCode = StateCode.AN, nameEn = "Andaman and Nicobar Islands", nameNative = "Andaman & Nicobar",
            primaryLanguage = Language.ENGLISH, supportedLanguages = listOf(Language.ENGLISH, Language.HINDI, Language.BENGALI, Language.TAMIL),
            defaultCollection = "news_en",
            stateAliases = listOf("AN", "Andaman and Nicobar", "Andaman & Nicobar", "अंडमान और निकोबार"),
            subDistrictLabel = "Tehsil", subDistrictLabelEn = "Tehsil", districts = AN_DISTRICTS
        ),
        StateCode.LD to EditionConfig(
            stateCode = StateCode.LD, nameEn = "Lakshadweep", nameNative = "ലക്ഷദ്വീപ്",
            primaryLanguage = Language.MALAYALAM, supportedLanguages = listOf(Language.MALAYALAM, Language.ENGLISH),
            defaultCollection = "news_ml",
            stateAliases = listOf("LD", "Lakshadweep", "ലക്ഷദ്വീപ്"),
            subDistrictLabel = "ദ്വീപ്", subDistrictLabelEn = "Island", districts = LD_DISTRICTS
        )
    )

    val ALL_EDITIONS_LIST: List<EditionConfig> = StateCode.entries.mapNotNull { EDITIONS[it] }

    val ALL_EXPANSION_DISTRICTS: List<String> = StateCode.entries
        .filter { it != StateCode.AP && it != StateCode.TS }
        .flatMap { EDITIONS[it]?.districts.orEmpty() }

    val ALL_COLLECTIONS: List<String> = listOf(
        "news", "news_hi", "news_pa", "news_gu", "news_en",
        "news_ta", "news_kn", "news_ml", "news_mr", "news_bn", "news_or", "news_as", "news_ur"
    )

    fun getAllDistricts(): List<String> = Constants.ALL_DISTRICTS + ALL_EXPANSION_DISTRICTS

    fun getEditionTopic(stateCode: StateCode, language: Language? = null): String {
        val validLang = validateLanguageForState(stateCode, language)
        return "edition_${validLang.code}_${stateCode.code.lowercase()}"
    }

    /**
     * District aliases across Pan-India states (native scripts + common city nicknames).
     */
    val EXPANSION_DISTRICT_ALIASES: Map<String, List<String>> = mapOf(
        // UP
        "Lucknow" to listOf("Lucknow", "लखनऊ"),
        "Varanasi" to listOf("Varanasi", "वाराणसी", "काशी", "बनारस", "Banaras", "Kashi"),
        "Prayagraj" to listOf("Prayagraj", "प्रयागराज", "Allahabad", "इलाहाबाद"),
        "Ayodhya" to listOf("Ayodhya", "अयोध्या", "Faizabad", "फैजाबाद"),
        "Gautam Buddha Nagar" to listOf("Gautam Buddha Nagar", "Noida", "नोएडा", "Greater Noida"),
        "Kanpur Nagar" to listOf("Kanpur Nagar", "Kanpur", "कानपुर"),
        "Agra" to listOf("Agra", "आगरा"),
        "Ghaziabad" to listOf("Ghaziabad", "गाजियाबाद"),
        "Gorakhpur" to listOf("Gorakhpur", "गोरखपुर"),
        "Meerut" to listOf("Meerut", "मेरठ"),
        "Mathura" to listOf("Mathura", "मथुरा"),
        // Punjab
        "Amritsar" to listOf("Amritsar", "ਅੰਮ੍ਰਿਤਸਰ", "अमृतसर"),
        "Ludhiana" to listOf("Ludhiana", "ਲੁਧਿਆਣਾ", "लुधियाना"),
        "Jalandhar" to listOf("Jalandhar", "ਜਲੰਧਰ", "जालंधर"),
        "Patiala" to listOf("Patiala", "ਪਟਿਆਲਾ", "पटियाला"),
        "Bathinda" to listOf("Bathinda", "ਬਠਿੰਡਾ", "बठिंडा"),
        "Sahibzada Ajit Singh Nagar" to listOf("Sahibzada Ajit Singh Nagar", "Mohali", "SAS Nagar", "ਮੋਹਾਲੀ", "मोहाली"),
        "Shahid Bhagat Singh Nagar" to listOf("Shahid Bhagat Singh Nagar", "Nawanshahr", "SBS Nagar", "ਨਵਾਂਸ਼ਹਿਰ"),
        "Rupnagar" to listOf("Rupnagar", "Ropar", "ਰੋਪੜ"),
        "Sri Muktsar Sahib" to listOf("Sri Muktsar Sahib", "Muktsar", "ਮੁਕਤਸਰ"),
        // UK / GA / MN / HP / GJ
        "Dehradun" to listOf("Dehradun", "देहरादून", "Rishikesh", "ऋषिकेश"),
        "Haridwar" to listOf("Haridwar", "हरिद्वार", "Roorkee", "रुड़की"),
        "Nainital" to listOf("Nainital", "नैनीताल", "Haldwani", "हल्द्वानी"),
        "Udham Singh Nagar" to listOf("Udham Singh Nagar", "Rudrapur", "रुद्रपुर"),
        "North Goa" to listOf("North Goa", "Panaji", "Panjim", "Mapusa", "Ponda"),
        "South Goa" to listOf("South Goa", "Margao", "Madgaon", "Vasco", "Vasco Da Gama"),
        "Imphal West" to listOf("Imphal West", "Imphal", "Lamphelpat"),
        "Imphal East" to listOf("Imphal East", "Porompat"),
        "Shimla" to listOf("Shimla", "शिमला"),
        "Kangra" to listOf("Kangra", "कांगड़ा", "Dharamshala", "धर्मशाला"),
        "Kullu" to listOf("Kullu", "कुल्लू", "Manali", "मनाली"),
        "Mandi" to listOf("Mandi", "मंडी"),
        "Solan" to listOf("Solan", "सोलन", "Baddi"),
        "Ahmedabad" to listOf("Ahmedabad", "અમદાવાદ", "अहमदाबाद"),
        "Surat" to listOf("Surat", "સુરત", "सूरत"),
        "Vadodara" to listOf("Vadodara", "વડોદરા", "Baroda", "वडोदरा"),
        "Rajkot" to listOf("Rajkot", "રાજકોટ", "राजकोट"),
        "Gandhinagar" to listOf("Gandhinagar", "ગાંધીનગર", "गांधीनगर"),
        "Bhavnagar" to listOf("Bhavnagar", "ભાવનગર"),
        "Jamnagar" to listOf("Jamnagar", "જામનગર"),
        "Junagadh" to listOf("Junagadh", "જૂનાગઢ"),
        "Kutch" to listOf("Kutch", "Kachchh", "Bhuj", "કચ્છ", "ભુજ"),
        "Valsad" to listOf("Valsad", "વલસાડ", "Vapi", "વાપી"),
        "Devbhoomi Dwarka" to listOf("Devbhoomi Dwarka", "Dwarka", "દ્વારકા"),
        "Gir Somnath" to listOf("Gir Somnath", "Veraval", "Somnath", "સોમનાથ"),
        // Pan-India major metros & hubs
        "Chennai" to listOf("Chennai", "சென்னை", "Madras"),
        "Coimbatore" to listOf("Coimbatore", "கோயம்புத்தூர்", "கோவை"),
        "Madurai" to listOf("Madurai", "மதுரை"),
        "Tiruchirappalli" to listOf("Tiruchirappalli", "Trichy", "திருச்சிராப்பள்ளி", "திருச்சி"),
        "Bengaluru Urban" to listOf("Bengaluru Urban", "Bengaluru", "Bangalore", "ಬೆಂಗಳೂರು"),
        "Mysuru" to listOf("Mysuru", "Mysore", "ಮೈಸೂರು"),
        "Dakshina Kannada" to listOf("Dakshina Kannada", "Mangaluru", "Mangalore", "ಮಂಗಳೂರು"),
        "Thiruvananthapuram" to listOf("Thiruvananthapuram", "Trivandrum", "തിരുവനന്തപുരം"),
        "Ernakulam" to listOf("Ernakulam", "Kochi", "Cochin", "കൊച്ചി", "എറണാകുളം"),
        "Kozhikode" to listOf("Kozhikode", "Calicut", "കോഴിക്കോട്"),
        "Mumbai City" to listOf("Mumbai City", "Mumbai", "मुंबई", "Bombay"),
        "Mumbai Suburban" to listOf("Mumbai Suburban", "Andheri", "Bandra", "Borivali"),
        "Pune" to listOf("Pune", "पुणे", "Poona"),
        "Nagpur" to listOf("Nagpur", "नागपूर", "नागपुर"),
        "Nashik" to listOf("Nashik", "नाशिक"),
        "Chhatrapati Sambhajinagar" to listOf("Chhatrapati Sambhajinagar", "Sambhajinagar", "छत्रपती संभाजीनगर"),
        "Jaipur" to listOf("Jaipur", "जयपुर"),
        "Jodhpur" to listOf("Jodhpur", "जोधपुर"),
        "Udaipur" to listOf("Udaipur", "उदयपुर"),
        "Bhopal" to listOf("Bhopal", "भोपाल"),
        "Indore" to listOf("Indore", "इंदौर"),
        "Gwalior" to listOf("Gwalior", "ग्वालियर"),
        "Jabalpur" to listOf("Jabalpur", "जबलपुर"),
        "Raipur" to listOf("Raipur", "रायपुर"),
        "Gurugram" to listOf("Gurugram", "Gurgaon", "गुरुग्राम"),
        "Faridabad" to listOf("Faridabad", "फरीदाबाद"),
        "Patna" to listOf("Patna", "पटना"),
        "Gaya" to listOf("Gaya", "गया"),
        "Muzaffarpur" to listOf("Muzaffarpur", "मुजफ्फरपुर"),
        "Ranchi" to listOf("Ranchi", "रांची"),
        "East Singhbhum" to listOf("East Singhbhum", "Jamshedpur", "जमशेदपुर"),
        "Kolkata" to listOf("Kolkata", "Calcutta", "কলকাতা"),
        "Howrah" to listOf("Howrah", "হাওড়া"),
        "Darjeeling" to listOf("Darjeeling", "Siliguri", "দার্জিলিং", "শিলিগুড়ি"),
        "Khordha" to listOf("Khordha", "Bhubaneswar", "ଭୁବନେଶ୍ୱର", "ଖୋର୍ଦ୍ଧା"),
        "Cuttack" to listOf("Cuttack", "କଟକ"),
        "Puri" to listOf("Puri", "ପୁରୀ"),
        "Kamrup Metropolitan" to listOf("Kamrup Metropolitan", "Guwahati", "গুৱাহাটী"),
        "Dibrugarh" to listOf("Dibrugarh", "ডিব্ৰুগড়"),
        "West Tripura" to listOf("West Tripura", "Agartala", "আগরতলা"),
        "New Delhi" to listOf("New Delhi", "नई दिल्ली", "Delhi", "दिल्ली"),
        "Srinagar" to listOf("Srinagar", "سری نگر", "श्रीनगर"),
        "Jammu" to listOf("Jammu", "جموں", "जम्मू"),
        "Leh" to listOf("Leh", "लेह", "لیہہ"),
        "Puducherry" to listOf("Puducherry", "Pondicherry", "புதுச்சேரி"),
        "South Andaman" to listOf("South Andaman", "Port Blair")
    )

    val EXPANSION_CONSTITUENCY_MAP: Map<String, Map<String, List<String>>> = mapOf(
        "Lucknow" to mapOf(
            "Lucknow Central" to listOf("Lucknow Sadar", "Hazratganj"),
            "Bakshi Ka Talab" to listOf("Bakshi Ka Talab"),
            "Mohanlalganj" to listOf("Mohanlalganj"),
            "Malihabad" to listOf("Malihabad"),
            "Sarojini Nagar" to listOf("Sarojini Nagar")
        ),
        "Varanasi" to mapOf(
            "Varanasi Cantt" to listOf("Varanasi Sadar"),
            "Pindra" to listOf("Pindra"),
            "Rohaniya" to listOf("Raja Talab")
        ),
        "Gautam Buddha Nagar" to mapOf(
            "Noida" to listOf("Dadri", "Noida"),
            "Jewar" to listOf("Jewar")
        ),
        "Prayagraj" to mapOf(
            "Phulpur" to listOf("Phulpur", "Soraon"),
            "Prayagraj North" to listOf("Sadar", "Karchhana"),
            "Meja" to listOf("Meja", "Koraon", "Handia", "Bara")
        ),
        "Ayodhya" to mapOf(
            "Ayodhya" to listOf("Sohawal", "Ayodhya Sadar"),
            "Bikapur" to listOf("Bikapur", "Milkipur", "Rudauli")
        ),
        "Amritsar" to mapOf(
            "Amritsar North" to listOf("Amritsar I", "Amritsar II"),
            "Ajnala" to listOf("Ajnala", "Lopoke"),
            "Baba Bakala" to listOf("Baba Bakala", "Majitha")
        ),
        "Ludhiana" to mapOf(
            "Ludhiana East" to listOf("Ludhiana East", "Ludhiana West"),
            "Khanna" to listOf("Khanna", "Samrala", "Payal"),
            "Jagraon" to listOf("Jagraon", "Raikot")
        ),
        "Jalandhar" to mapOf(
            "Jalandhar Central" to listOf("Jalandhar I", "Jalandhar II"),
            "Phillaur" to listOf("Phillaur", "Nakodar", "Shahkot")
        ),
        "Patiala" to mapOf(
            "Patiala Urban" to listOf("Patiala"),
            "Rajpura" to listOf("Rajpura", "Ghanaur"),
            "Nabha" to listOf("Nabha", "Samana", "Patran")
        ),
        "Sahibzada Ajit Singh Nagar" to mapOf(
            "SAS Nagar" to listOf("Mohali"),
            "Kharar" to listOf("Kharar"),
            "Dera Bassi" to listOf("Dera Bassi")
        ),
        "Dehradun" to mapOf(
            "Dehradun Cantt" to listOf("Dehradun", "Doiwala"),
            "Rishikesh" to listOf("Rishikesh"),
            "Vikasnagar" to listOf("Vikasnagar", "Chakrata", "Kalsi", "Tyuni")
        ),
        "Haridwar" to mapOf(
            "Haridwar" to listOf("Haridwar"),
            "Roorkee" to listOf("Roorkee", "Bhagwanpur"),
            "Laksar" to listOf("Laksar")
        ),
        "Nainital" to mapOf(
            "Nainital" to listOf("Nainital", "Bhimtal", "Dhari"),
            "Haldwani" to listOf("Haldwani", "Lalkuan", "Kaladhungi", "Ramnagar")
        ),
        "North Goa" to mapOf(
            "Panaji" to listOf("Tiswadi"),
            "Mapusa" to listOf("Bardez"),
            "Pernem" to listOf("Pernem"),
            "Bicholim" to listOf("Bicholim"),
            "Valpoi" to listOf("Sattari"),
            "Ponda" to listOf("Ponda")
        ),
        "South Goa" to mapOf(
            "Margao" to listOf("Salcete"),
            "Vasco Da Gama" to listOf("Mormugao"),
            "Quepem" to listOf("Quepem"),
            "Sanguem" to listOf("Sanguem"),
            "Canacona" to listOf("Canacona"),
            "Sanvordem" to listOf("Dharbandora")
        ),
        "Imphal West" to mapOf(
            "Thangmeiband" to listOf("Lamphelpat", "Patsoi"),
            "Wangoi" to listOf("Wangoi", "Lamsang")
        ),
        "Imphal East" to mapOf(
            "Wangkhei" to listOf("Porompat", "Keirao Bitra", "Sawombung")
        ),
        "Bishnupur" to mapOf(
            "Moirang" to listOf("Moirang", "Bishnupur", "Nambol")
        ),
        "Thoubal" to mapOf(
            "Thoubal" to listOf("Thoubal", "Lilong")
        ),
        "Shimla" to mapOf(
            "Shimla" to listOf("Shimla Urban", "Shimla Rural"),
            "Theog" to listOf("Theog", "Chopal", "Rohru", "Rampur")
        ),
        "Kangra" to mapOf(
            "Dharamshala" to listOf("Dharamshala", "Kangra", "Shahpur"),
            "Palampur" to listOf("Palampur", "Baijnath", "Nurpur", "Dehra")
        ),
        "Kullu" to mapOf(
            "Manali" to listOf("Manali", "Kullu", "Banjar", "Anni")
        ),
        "Solan" to mapOf(
            "Solan" to listOf("Solan", "Kasauli", "Arki"),
            "Nalagarh" to listOf("Nalagarh", "Baddi")
        ),
        "Ahmedabad" to mapOf(
            "Ellisbridge" to listOf("Ahmedabad City", "Daskroi"),
            "Sanand" to listOf("Sanand", "Bavla", "Dholka", "Viramgam", "Dhandhuka")
        ),
        "Surat" to mapOf(
            "Majura" to listOf("Surat City", "Chorasi"),
            "Bardoli" to listOf("Bardoli", "Kamrej", "Olpad", "Mandvi", "Mangrol", "Mahuva", "Palsana")
        ),
        "Vadodara" to mapOf(
            "Vadodara City" to listOf("Vadodara", "Padra"),
            "Savli" to listOf("Savli", "Waghodia", "Dabhoi", "Karjan", "Sinor")
        ),
        "Rajkot" to mapOf(
            "Rajkot West" to listOf("Rajkot", "Lodhika", "Kotda Sangani"),
            "Gondal" to listOf("Gondal", "Jetpur", "Dhoraji", "Upleta", "Jasdan")
        ),
        "Kutch" to mapOf(
            "Bhuj" to listOf("Bhuj", "Nakhatrana", "Mandvi", "Mundra"),
            "Gandhidham" to listOf("Gandhidham", "Anjar", "Bhachau", "Rapar")
        ),
        "Valsad" to mapOf(
            "Valsad" to listOf("Valsad", "Dharampur", "Kaprada"),
            "Pardi" to listOf("Vapi", "Pardi", "Umbergaon")
        )
    )

    fun validateLanguageForState(stateCode: StateCode, requested: Language?): Language {
        val edition = EDITIONS[stateCode] ?: EDITIONS[StateCode.AP]!!
        if (requested != null && edition.supportedLanguages.contains(requested)) {
            return requested
        }
        return edition.primaryLanguage
    }

    /**
     * Resolves the target Firestore collection for any of the 36 regions × 13 languages.
     * AP & TS ALWAYS return "news" (100% backward compatible with 98,000+ legacy articles).
     */
    fun getCollectionForEdition(stateCode: StateCode?, language: Language?): String {
        val resolved = stateCode ?: StateCode.AP
        if (resolved == StateCode.AP || resolved == StateCode.TS) {
            return "news"
        }
        val validLang = validateLanguageForState(resolved, language)
        return when (validLang) {
            Language.TELUGU -> "news"
            Language.HINDI -> "news_hi"
            Language.PUNJABI -> "news_pa"
            Language.GUJARATI -> "news_gu"
            Language.ENGLISH -> "news_en"
            Language.TAMIL -> "news_ta"
            Language.KANNADA -> "news_kn"
            Language.MALAYALAM -> "news_ml"
            Language.MARATHI -> "news_mr"
            Language.BENGALI -> "news_bn"
            Language.ODIA -> "news_or"
            Language.ASSAMESE -> "news_as"
            Language.URDU -> "news_ur"
        }
    }

    fun getCollectionForPost(post: NewsPost): String {
        val st = resolveStateCode(post.stateCode?.takeIf { it.isNotBlank() } ?: post.state, post.district)
        val lang = post.language?.let { Language.fromCode(it) }
        return getCollectionForEdition(st, lang)
    }

    /**
     * Resolves any state string/alias, StateCode enum, or unambiguous district name into a canonical StateCode.
     * Ambiguous districts (Hamirpur, Bilaspur, Pratapgarh, etc.) return null unless rawState is explicitly given.
     */
    fun resolveStateCode(rawState: Any?, rawDistrict: String? = null): StateCode? {
        if (rawState is StateCode) return rawState
        val stateStr = when (rawState) {
            is String -> rawState
            else -> rawState?.toString()
        }

        if (!stateStr.isNullOrBlank()) {
            StateCode.fromCode(stateStr)?.let { return it }
            val clean = stateStr.trim()
            for (ed in ALL_EDITIONS_LIST) {
                if (ed.nameEn.equals(clean, ignoreCase = true) ||
                    ed.nameNative.equals(clean, ignoreCase = true) ||
                    ed.stateAliases.any { it.equals(clean, ignoreCase = true) }
                ) {
                    return ed.stateCode
                }
            }
        }

        if (!rawDistrict.isNullOrBlank()) {
            val cleanDist = rawDistrict.trim()
            val lowerDist = cleanDist.lowercase()
            if (AMBIGUOUS_DISTRICTS.contains(lowerDist)) {
                return null
            }

            for (ed in ALL_EDITIONS_LIST) {
                if (ed.districts.any { it.equals(cleanDist, ignoreCase = true) }) {
                    return ed.stateCode
                }
            }
            if (Constants.TS_IDENTIFIERS.any { it.equals(cleanDist, ignoreCase = true) }) return StateCode.TS
            if (Constants.AP_IDENTIFIERS.any { it.equals(cleanDist, ignoreCase = true) }) return StateCode.AP

            for ((canonicalDist, aliases) in EXPANSION_DISTRICT_ALIASES) {
                if (aliases.any { it.equals(cleanDist, ignoreCase = true) }) {
                    if (AMBIGUOUS_DISTRICTS.contains(canonicalDist.lowercase())) return null
                    return resolveStateCode(null, canonicalDist)
                }
            }
        }
        return null
    }

    fun getStateFirestoreAliases(stateCode: StateCode): List<String> {
        return EDITIONS[stateCode]?.stateAliases?.take(10) ?: listOf(stateCode.code)
    }

    fun isExpansionDistrict(district: String?): Boolean {
        if (district.isNullOrBlank()) return false
        val clean = district.trim()
        if (ALL_EXPANSION_DISTRICTS.any { it.equals(clean, ignoreCase = true) }) return true
        return EXPANSION_DISTRICT_ALIASES.values.any { aliases ->
            aliases.any { it.equals(clean, ignoreCase = true) }
        }
    }

    fun getExpansionDistrictAliases(district: String?): List<String> {
        if (district.isNullOrBlank()) return emptyList()
        val clean = district.trim()
        for ((canonical, aliases) in EXPANSION_DISTRICT_ALIASES) {
            if (canonical.equals(clean, ignoreCase = true) || aliases.any { it.equals(clean, ignoreCase = true) }) {
                return aliases
            }
        }
        return listOf(clean)
    }

    fun getSubDistrictsForDistrict(district: String?, stateCode: StateCode? = null): List<String> {
        if (district.isNullOrBlank()) return emptyList()
        val clean = district.trim()
        Constants.MANDAL_DATA[clean]?.let { if (it.isNotEmpty()) return it }
        Constants.MANDAL_DATA.entries.firstOrNull { it.key.trim().equals(clean, ignoreCase = true) }?.value?.let {
            if (it.isNotEmpty()) return it
        }
        val fromFullCatalog = ExpansionSubDistrictData.getSubDistricts(clean, stateCode)
        if (fromFullCatalog.isNotEmpty()) return fromFullCatalog
        val map = EXPANSION_CONSTITUENCY_MAP[clean]
            ?: EXPANSION_CONSTITUENCY_MAP.entries.firstOrNull { it.key.equals(clean, ignoreCase = true) }?.value
            ?: return listOf("$clean Central", "$clean Rural")
        return map.values.flatten().distinct()
    }

    fun getLocalizedSubDistrictLabel(stateCode: StateCode, lang: Language): String {
        val ed = EDITIONS[stateCode]
        if (lang == Language.ENGLISH) {
            return ed?.subDistrictLabelEn ?: "Mandal"
        }
        if (ed != null && lang == ed.primaryLanguage) {
            return ed.subDistrictLabel
        }
        return when (lang) {
            Language.TELUGU -> when (ed?.subDistrictLabelEn) {
                "Taluka", "Taluk" -> "తాలూకా"
                "Sub-Division" -> "సబ్-డివిజన్"
                "Block" -> "బ్లాక్"
                "Tehsil" -> "తహసీల్"
                else -> "మండలం"
            }
            Language.HINDI -> when (ed?.subDistrictLabelEn) {
                "Taluka", "Taluk" -> "तालुका"
                "Sub-Division" -> "उप-मंडल"
                "Block" -> "प्रखंड"
                "Mandal" -> "मंडल"
                else -> "तहसील"
            }
            Language.PUNJABI -> "ਤਹਿਸੀਲ"
            Language.GUJARATI -> "તાલુકો"
            Language.TAMIL -> "வட்டம்"
            Language.KANNADA -> "ತಾಲೂಕು"
            Language.MALAYALAM -> "താലൂക്ക്"
            Language.MARATHI -> "तालुका"
            Language.BENGALI -> "ব্লক"
            Language.ODIA -> "ତହସିଲ"
            Language.ASSAMESE -> "চক্ৰ"
            Language.URDU -> "تحصیل"
            Language.ENGLISH -> ed?.subDistrictLabelEn ?: "Mandal"
        }
    }

    private val STATE_CENTROIDS: List<StateCentroid> = listOf(
        // Compact UTs & small states checked with tight priority radii
        StateCentroid(StateCode.DL, 28.6139, 77.2090, 40.0),
        StateCentroid(StateCode.CH, 30.7333, 76.7794, 25.0),
        StateCentroid(StateCode.PY, 11.9416, 79.8083, 35.0),
        StateCentroid(StateCode.DN, 20.3974, 72.8328, 45.0),
        StateCentroid(StateCode.LD, 10.5593, 72.6358, 220.0),
        StateCentroid(StateCode.AN, 11.6234, 92.7265, 360.0),
        StateCentroid(StateCode.GA, 15.4909, 73.8278, 70.0),
        StateCentroid(StateCode.SK, 27.3389, 88.6065, 70.0),
        StateCentroid(StateCode.TR, 23.8315, 91.2868, 95.0),
        StateCentroid(StateCode.MN, 24.8170, 93.9368, 110.0),
        StateCentroid(StateCode.MZ, 23.7271, 92.7176, 120.0),
        StateCentroid(StateCode.NL, 25.6751, 94.1086, 115.0),
        StateCentroid(StateCode.ML, 25.5788, 91.8933, 130.0),
        StateCentroid(StateCode.AR, 27.8000, 94.3000, 220.0),
        StateCentroid(StateCode.AS, 26.2006, 92.9376, 260.0),
        StateCentroid(StateCode.KL, 10.1632, 76.6413, 250.0),
        StateCentroid(StateCode.TN, 11.1271, 78.6569, 320.0),
        StateCentroid(StateCode.KA, 14.5204, 75.7224, 340.0),
        StateCentroid(StateCode.AP, 15.9129, 79.7400, 340.0),
        StateCentroid(StateCode.TS, 17.8749, 79.0193, 250.0),
        StateCentroid(StateCode.MH, 19.7515, 75.7139, 440.0),
        StateCentroid(StateCode.GJ, 22.2587, 71.1924, 330.0),
        StateCentroid(StateCode.RJ, 27.0238, 74.2179, 430.0),
        StateCentroid(StateCode.MP, 23.4733, 77.9479, 410.0),
        StateCentroid(StateCode.CG, 21.2787, 81.8661, 290.0),
        StateCentroid(StateCode.OD, 20.9517, 85.0985, 290.0),
        StateCentroid(StateCode.WB, 22.9868, 87.8550, 290.0),
        StateCentroid(StateCode.JH, 23.6102, 85.2799, 230.0),
        StateCentroid(StateCode.BR, 25.6093, 85.1376, 260.0),
        StateCentroid(StateCode.UP, 26.8467, 80.9462, 390.0),
        StateCentroid(StateCode.UK, 30.0668, 79.0193, 180.0),
        StateCentroid(StateCode.HP, 31.8000, 77.1734, 180.0),
        StateCentroid(StateCode.PB, 31.1471, 75.3412, 180.0),
        StateCentroid(StateCode.HR, 29.0588, 76.0856, 170.0),
        StateCentroid(StateCode.JK, 33.7782, 75.5000, 220.0),
        StateCentroid(StateCode.LA, 34.1526, 77.5771, 260.0)
    )

    private fun haversineKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        return r * 2 * atan2(sqrt(a), sqrt(1 - a))
    }

    /**
     * Pan-India GPS coordinate suggestion using Haversine nearest centroid with compact-UT priority.
     */
    fun suggestStateFromCoords(lat: Double, lon: Double): StateCode? {
        if (lat !in 6.0..37.5 || lon !in 67.5..97.5) return null
        // Compact UTs / small states take priority when within their tight radius
        for (c in STATE_CENTROIDS.take(8)) {
            if (haversineKm(lat, lon, c.lat, c.lon) <= c.radiusKm) {
                return c.code
            }
        }
        var best: StateCode? = null
        var bestDist = Double.MAX_VALUE
        for (c in STATE_CENTROIDS) {
            val d = haversineKm(lat, lon, c.lat, c.lon)
            if (d <= c.radiusKm * 1.35 && d < bestDist) {
                bestDist = d
                best = c.code
            }
        }
        return best
    }

    fun getAllowedCollectionsForManager(manager: com.alfanews.telugu.models.User?): List<String> {
        if (manager == null || manager.role != com.alfanews.telugu.models.UserRole.REGIONAL_INCHARGE) {
            return ALL_COLLECTIONS
        }
        val rawState = manager.assignedState?.trim()?.uppercase().orEmpty()
        if (rawState == "ALL") return ALL_COLLECTIONS
        val resolved = if (rawState.isNotEmpty()) resolveStateCode(rawState) else null
        if (resolved != null) {
            return listOf(getCollectionForEdition(resolved, null))
        }
        val cols = manager.assignedDistricts
            .mapNotNull { resolveStateCode(null, it) }
            .map { getCollectionForEdition(it, null) }
            .distinct()
        return if (cols.isNotEmpty()) cols else ALL_COLLECTIONS
    }

    fun matchesAssignedScope(
        recordState: String?,
        recordDistrict: String?,
        manager: com.alfanews.telugu.models.User?
    ): Boolean {
        if (manager == null || manager.role != com.alfanews.telugu.models.UserRole.REGIONAL_INCHARGE) {
            return true
        }
        val rawState = manager.assignedState?.trim()?.uppercase().orEmpty()
        if (rawState == "ALL") return true

        val assignedStateCode = if (rawState.isNotEmpty()) resolveStateCode(rawState) else null
        val assignedDists = manager.assignedDistricts.map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        if (assignedStateCode == null && assignedDists.isEmpty()) return true

        val recDist = recordDistrict?.trim().orEmpty()
        val recStateCode = resolveStateCode(recordState, recDist.ifEmpty { null })

        if (assignedStateCode != null) {
            if (recStateCode != assignedStateCode) return false
            val stateDistricts = EDITIONS[assignedStateCode]?.districts?.map { it.lowercase() } ?: emptyList()
            val sameStateAssignedDists = assignedDists.filter { stateDistricts.contains(it) }
            if (sameStateAssignedDists.isNotEmpty()) {
                return recDist.isNotEmpty() && sameStateAssignedDists.contains(recDist.lowercase())
            }
            return true
        }

        return recDist.isNotEmpty() && assignedDists.contains(recDist.lowercase())
    }
}
