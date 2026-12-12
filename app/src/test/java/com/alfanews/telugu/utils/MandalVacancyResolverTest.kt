package com.alfanews.telugu.utils

import com.alfanews.telugu.models.Language
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MandalVacancyResolverTest {

    @Test
    fun testNormalizeAndCompareMandalNamesAcrossFormattingAndSuffixes() {
        assertEquals("కొణిజర్ల", MandalVacancyResolver.normalizeMandalName(" కొణిజర్ల మండలం "))
        assertTrue(MandalVacancyResolver.areMandalNamesEquivalent("కొణిజర్ల", "కొణిజర్ల మండలం"))
        assertTrue(MandalVacancyResolver.areMandalNamesEquivalent("Lucknow Sadar", "lucknow sadar tehsil"))
        assertFalse(MandalVacancyResolver.areMandalNamesEquivalent("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్"))
    }

    @Test
    fun testExtractActiveOccupiedMandalsIgnoresSuspendedDowngradedAndNonReporters() {
        val records = listOf(
            ActiveReporterAreaRecord(id = "1", role = "REPORTER", assignedMandal = "చేజర్ల"),
            ActiveReporterAreaRecord(id = "2", role = 2, mandal = "కోవూరు", suspended = true),
            ActiveReporterAreaRecord(id = "3", role = "REPORTER", assignedMandal = "బుచ్చిరెడ్డిపాలెం", previouslyDowngraded = true),
            ActiveReporterAreaRecord(id = "4", role = "SUBSCRIBER", assignedMandal = "నెల్లూరు అర్బన్"),
            ActiveReporterAreaRecord(id = "5", role = "STAFF_REPORTER", mandalam = "కావలి"),
            ActiveReporterAreaRecord(id = "6", role = "REPORTER", assignedMandal = "చేజర్ల మండలం") // duplicate after normalization
        )

        val occupied = MandalVacancyResolver.extractActiveOccupiedMandals(records)
        assertEquals(2, occupied.size)
        assertTrue(MandalVacancyResolver.isMandalOccupied("చేజర్ల", occupied))
        assertTrue(MandalVacancyResolver.isMandalOccupied("కావలి", occupied))
        assertFalse(MandalVacancyResolver.isMandalOccupied("కోవూరు", occupied))
        assertFalse(MandalVacancyResolver.isMandalOccupied("బుచ్చిరెడ్డిపాలెం", occupied))
        assertFalse(MandalVacancyResolver.isMandalOccupied("నెల్లూరు అర్బన్", occupied))
    }

    @Test
    fun testResolveVacantMandalReturnsUserOwnMandalWhenVacant() {
        val mandals = listOf("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్", "చేజర్ల", "కోవూరు")
        val occupied = listOf("చేజర్ల")

        val resolved = MandalVacancyResolver.resolveVacantMandalInDistrict(
            districtMandals = mandals,
            occupiedMandals = occupied,
            userMandal = "నెల్లూరు అర్బన్"
        )

        assertNotNull(resolved)
        assertEquals("నెల్లూరు అర్బన్", resolved!!.targetMandal)
        assertEquals("నెల్లూరు అర్బన్", resolved.userMandal)
        assertFalse(resolved.isNeighborMandal)
        assertFalse(resolved.userMandalOccupied)
    }

    @Test
    fun testResolveVacantMandalPrefersConstituencySiblingWhenOwnMandalOccupied() {
        val mandals = listOf("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్", "చేజర్ల", "కోవూరు", "బుచ్చిరెడ్డిపాలెం")
        val occupied = listOf("నెల్లూరు అర్బన్")
        val siblings = listOf("నెల్లూరు అర్బన్", "కోవూరు")

        val resolved = MandalVacancyResolver.resolveVacantMandalInDistrict(
            districtMandals = mandals,
            occupiedMandals = occupied,
            userMandal = "నెల్లూరు అర్బన్",
            siblingMandals = siblings
        )

        assertNotNull(resolved)
        assertEquals("కోవూరు", resolved!!.targetMandal)
        assertEquals("నెల్లూరు అర్బన్", resolved.userMandal)
        assertTrue(resolved.isNeighborMandal)
        assertTrue(resolved.userMandalOccupied)
    }

    @Test
    fun testResolveVacantMandalSearchesOutwardWhenNoSiblingAvailable() {
        val mandals = listOf("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్", "చేజర్ల", "కోవూరు")
        val occupied = listOf("నెల్లూరు రూరల్", "చేజర్ల")

        val resolved = MandalVacancyResolver.resolveVacantMandalInDistrict(
            districtMandals = mandals,
            occupiedMandals = occupied,
            userMandal = "నెల్లూరు రూరల్"
        )

        assertNotNull(resolved)
        assertEquals("నెల్లూరు అర్బన్", resolved!!.targetMandal)
        assertTrue(resolved.isNeighborMandal)
        assertTrue(resolved.userMandalOccupied)
    }

    @Test
    fun testResolveVacantMandalReturnsNullWhenEntireDistrictIsOccupied() {
        val mandals = listOf("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్")
        val occupied = listOf("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్")

        val resolved = MandalVacancyResolver.resolveVacantMandalInDistrict(
            districtMandals = mandals,
            occupiedMandals = occupied,
            userMandal = "నెల్లూరు అర్బన్"
        )

        assertNull(resolved)
    }

    @Test
    fun testGetAdjacentDistrictCandidatesReturnsNearestDistricts() {
        val districts = listOf("ప్రకాశం", "నెల్లూరు", "తిరుపతి", "చిత్తూరు")
        val adjacent = MandalVacancyResolver.getAdjacentDistrictCandidates(
            stateDistricts = districts,
            currentDistrict = "నెల్లూరు",
            maxCount = 2
        )
        assertEquals(listOf("తిరుపతి", "ప్రకాశం"), adjacent)
    }

    @Test
    fun testCrossScriptPhoneticSkeletonMatchesEnglishAndTeluguMandalNames() {
        assertEquals(
            MandalVacancyResolver.toPhoneticSkeleton("Nellore"),
            MandalVacancyResolver.toPhoneticSkeleton("నెల్లూరు")
        )
        assertEquals(
            MandalVacancyResolver.toPhoneticSkeleton("Chejerla"),
            MandalVacancyResolver.toPhoneticSkeleton("చేజర్ల")
        )
        assertEquals(
            MandalVacancyResolver.toPhoneticSkeleton("Kovur"),
            MandalVacancyResolver.toPhoneticSkeleton("కోవూరు")
        )
        assertEquals(
            MandalVacancyResolver.toPhoneticSkeleton("Buchireddypalem"),
            MandalVacancyResolver.toPhoneticSkeleton("బుచ్చిరెడ్డిపాలెం")
        )
        assertEquals(
            MandalVacancyResolver.toPhoneticSkeleton("Secunderabad"),
            MandalVacancyResolver.toPhoneticSkeleton("సికింద్రాబాద్")
        )
    }

    @Test
    fun testMatchGeoAddressToMandalHandlesNelloreUrbanRuralAndEnglishInputs() {
        val nelloreMandals = listOf(
            "నెల్లూరు అర్బన్",
            "నెల్లూరు రూరల్",
            "చేజర్ల",
            "కోవూరు",
            "బుచ్చిరెడ్డిపాలెం",
            "కావలి"
        )

        // User physically in Nellore city (Geocoder returns "Nellore" or "Nellore Municipal Corporation")
        assertEquals(
            "నెల్లూరు అర్బన్",
            MandalVacancyResolver.matchGeoAddressToMandal(
                districtMandals = nelloreMandals,
                geoCandidates = listOf("Nellore Municipal Corporation", "Nellore")
            )
        )

        // Explicit rural qualifier selects Nellore Rural
        assertEquals(
            "నెల్లూరు రూరల్",
            MandalVacancyResolver.matchGeoAddressToMandal(
                districtMandals = nelloreMandals,
                geoCandidates = listOf("Nellore Rural Mandal")
            )
        )

        // English Geocoder candidate matches Telugu mandal name
        assertEquals(
            "చేజర్ల",
            MandalVacancyResolver.matchGeoAddressToMandal(
                districtMandals = nelloreMandals,
                geoCandidates = listOf("Chejerla")
            )
        )
        assertEquals(
            "కోవూరు",
            MandalVacancyResolver.matchGeoAddressToMandal(
                districtMandals = nelloreMandals,
                geoCandidates = listOf("Kovur")
            )
        )
    }

    @Test
    fun testEndToEndLiveGpsNelloreUrbanPriorityOverSelectedChejerla() {
        val nelloreMandals = listOf("నెల్లూరు అర్బన్", "నెల్లూరు రూరల్", "చేజర్ల", "కోవూరు")

        // Geocoder detects Nellore city -> maps to నెల్లూరు అర్బన్ (even if user selected చేజర్ల in app)
        val liveGpsMandal = MandalVacancyResolver.matchGeoAddressToMandal(
            districtMandals = nelloreMandals,
            geoCandidates = listOf("Nellore")
        )
        assertEquals("నెల్లూరు అర్బన్", liveGpsMandal)

        // Case A: నెల్లూరు అర్బన్ has NO reporter -> announces నెల్లూరు అర్బన్
        val vacantCase = MandalVacancyResolver.resolveVacantMandalInDistrict(
            districtMandals = nelloreMandals,
            occupiedMandals = listOf("చేజర్ల"),
            userMandal = liveGpsMandal
        )
        assertNotNull(vacantCase)
        assertEquals("నెల్లూరు అర్బన్", vacantCase!!.targetMandal)
        assertFalse(vacantCase.isNeighborMandal)

        // Case B: నెల్లూరు అర్బన్ already has a reporter -> picks nearest vacant neighbor (నెల్లూరు రూరల్)
        val occupiedCase = MandalVacancyResolver.resolveVacantMandalInDistrict(
            districtMandals = nelloreMandals,
            occupiedMandals = listOf("నెల్లూరు అర్బన్"),
            userMandal = liveGpsMandal
        )
        assertNotNull(occupiedCase)
        assertEquals("నెల్లూరు రూరల్", occupiedCase!!.targetMandal)
        assertTrue(occupiedCase.isNeighborMandal)
    }

    @Test
    fun testMatchGeoDistrictMatchesCanonicalTeluguDistrictFromEnglishGeocoder() {
        val apDistricts = listOf("నెల్లూరు", "గుంటూరు", "తిరుపతి", "ప్రకాశం")

        assertEquals(
            "నెల్లూరు",
            MandalVacancyResolver.matchGeoDistrict(
                stateDistricts = apDistricts,
                geoDistrictCandidates = listOf("Sri Potti Sriramulu Nellore", "Nellore")
            )
        )
        assertEquals(
            "గుంటూరు",
            MandalVacancyResolver.matchGeoDistrict(
                stateDistricts = apDistricts,
                geoDistrictCandidates = listOf("Guntur District")
            )
        )
    }

    @Test
    fun testLocalizedCopyCoversAllFiveStateNativeLanguagesWithoutAiMention() {
        val telugu = MandalVacancyResolver.getRecruitmentAdCopy(
            lang = Language.TELUGU,
            subDistrictLabel = "మండలం",
            districtDisplay = "నెల్లూరు",
            targetMandal = "నెల్లూరు అర్బన్"
        )
        assertEquals("మండలానికి విలేకరి కావలెను", telugu.subHeadline)
        assertEquals("ఇప్పుడే అప్లై చేయండి", telugu.ctaLabel)
        assertTrue(telugu.bodyText.contains("నెల్లూరు అర్బన్"))

        val hindi = MandalVacancyResolver.getRecruitmentAdCopy(
            lang = Language.HINDI,
            subDistrictLabel = "तहसील",
            districtDisplay = "लखनऊ",
            targetMandal = "Lucknow Sadar"
        )
        assertEquals("तहसील के लिए रिपोर्टर चाहिए", hindi.subHeadline)
        assertEquals("अभी आवेदन करें", hindi.ctaLabel)

        val punjabi = MandalVacancyResolver.getRecruitmentAdCopy(
            lang = Language.PUNJABI,
            subDistrictLabel = "ਤਹਿਸੀਲ",
            districtDisplay = "ਲੁਧਿਆਣਾ",
            targetMandal = "Ludhiana East"
        )
        assertEquals("ਤਹਿਸੀਲ ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ", punjabi.subHeadline)
        assertEquals("ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ", punjabi.ctaLabel)

        val gujarati = MandalVacancyResolver.getRecruitmentAdCopy(
            lang = Language.GUJARATI,
            subDistrictLabel = "તાલુકો",
            districtDisplay = "અમદાવાદ",
            targetMandal = "Sanand"
        )
        assertEquals("તાલુકો માટે રિપોર્ટર જોઈએ છે", gujarati.subHeadline)
        assertEquals("હમણાં અરજી કરો", gujarati.ctaLabel)

        val english = MandalVacancyResolver.getRecruitmentAdCopy(
            lang = Language.ENGLISH,
            subDistrictLabel = "Taluka",
            districtDisplay = "North Goa",
            targetMandal = "Bardez"
        )
        assertEquals("Reporter Wanted for Taluka", english.subHeadline)
        assertEquals("Apply Now", english.ctaLabel)

        // Ensure zero AI/Bot/Gemini mentions in any language copy
        val allText = listOf(telugu, hindi, punjabi, gujarati, english)
            .joinToString(" ") { "${it.topTag} ${it.loadingText} ${it.kicker} ${it.subHeadline} ${it.bodyText} ${it.ctaLabel}" }
            .lowercase()
        assertFalse(allText.contains("gemini"))
        assertFalse(allText.contains("ai "))
        assertFalse(allText.contains("bot"))
    }
}
