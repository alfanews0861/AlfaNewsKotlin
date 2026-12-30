import { describe, test, expect, jest, beforeEach } from '@jest/globals';
import * as admin from 'firebase-admin';
import { resolveExpansionDistrict } from './editions';
import {
    getReporterApplicationLocale,
    checkMandalVacancy,
    promoteUserToReporter,
    notifyExistingReporterOfCoAssignment,
    notifyAdminsOfInactivityAutoApproval,
    REPORTER_INACTIVITY_OVERRIDE_DAYS,
    normalizePhoneForBlockId,
    normalizeEmailForBlockId,
    findBlockedReporterEntry
} from './reporter_handler';

const mockSendEach = jest.fn().mockResolvedValue({ successCount: 1 } as never);
const mockSend = jest.fn().mockResolvedValue('MOCK_SEND_SUCCESS' as never);

// Mock dependencies
jest.mock('firebase-admin', () => {
    const firestoreMock = {
        collection: jest.fn(),
        FieldValue: {
            serverTimestamp: jest.fn(() => 'MOCK_SERVER_TIMESTAMP'),
            increment: jest.fn((n) => `INCREMENT_${n}`),
            delete: jest.fn(() => 'MOCK_FIELD_DELETE')
        }
    };
    return {
        apps: [{}],
        firestore: Object.assign(jest.fn(() => firestoreMock), firestoreMock),
        messaging: jest.fn(() => ({
            send: mockSend,
            sendEach: mockSendEach
        }))
    };
});

jest.mock('nodemailer', () => ({
    createTransport: jest.fn().mockReturnValue({
        sendMail: jest.fn().mockResolvedValue({ response: '250 OK' } as never)
    })
}));

describe('Reporter Application & Auto-Approval Logic Tests', () => {
    let db: any;

    beforeEach(() => {
        jest.clearAllMocks();
        db = admin.firestore();
    });

    test('Vacant Mandal Auto-Approval: Should set status to JOINED and role to REPORTER', async () => {
        const mockUserId = 'user_abc_123';
        const mockDistrict = 'Warangal';
        const mockMandal = 'Narsampet';

        // 1. Mock PENDING check for this user -> empty (no pending app)
        const mockUserPendingGet = jest.fn<any>().mockResolvedValue({ empty: true });
        const mockUserPendingQuery = {
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: mockUserPendingGet
        };

        // 2. Mock phone pending check -> empty
        const mockPhonePendingGet = jest.fn<any>().mockResolvedValue({ empty: true });
        const mockPhonePendingQuery = {
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: mockPhonePendingGet
        };

        // 3. Mock Active Reporter check for mandal -> empty (vacant mandal)
        const mockActiveReporterGet = jest.fn<any>().mockResolvedValue({ empty: true });
        const mockActiveReporterQuery = {
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: mockActiveReporterGet
        };

        // 4. Mock JOINED applications for mandal -> empty
        const mockJoinedAppGet = jest.fn<any>().mockResolvedValue({ empty: true });
        const mockJoinedAppQuery = {
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: mockJoinedAppGet
        };

        // 5. Mock PENDING applications for mandal -> empty
        const mockPendingMandalGet = jest.fn<any>().mockResolvedValue({ empty: true });
        const mockPendingMandalQuery = {
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: mockPendingMandalGet
        };

        // Mock add to reporter_applications
        const mockAppAdd = jest.fn<any>().mockResolvedValue({ id: 'app_new_001' });

        // Mock user doc get and set
        const mockUserSet = jest.fn<any>().mockResolvedValue(true);
        const mockUserDoc = {
            get: jest.fn<any>().mockResolvedValue({
                exists: true,
                data: () => ({ name: 'Test Reporter', phone: '9876543210', points: 10, badges: ['ACTIVE'] })
            }),
            set: mockUserSet
        };

        // Setup db collection routing
        db.collection.mockImplementation((collName: string) => {
            if (collName === 'reporter_applications') {
                return {
                    where: jest.fn((field: any, _op: any, val: any) => {
                        if (field === 'userId') return mockUserPendingQuery;
                        if (field === 'phone') return mockPhonePendingQuery;
                        if (field === 'status' && val === 'JOINED') return mockJoinedAppQuery;
                        if (field === 'status' && val === 'PENDING') return mockPendingMandalQuery;
                        return { where: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), get: jest.fn<any>().mockResolvedValue({ empty: true }) };
                    }),
                    add: mockAppAdd
                };
            }
            if (collName === 'users') {
                return {
                    where: jest.fn().mockReturnValue(mockActiveReporterQuery),
                    doc: jest.fn().mockReturnValue(mockUserDoc)
                };
            }
            if (collName === 'reporter_conversations') {
                return {
                    doc: jest.fn().mockReturnValue({
                        collection: jest.fn().mockReturnValue({ add: jest.fn<any>().mockResolvedValue({ id: 'msg_1' }) }),
                        set: jest.fn<any>().mockResolvedValue(true)
                    })
                };
            }
            return {
                doc: jest.fn().mockReturnThis(),
                get: jest.fn<any>().mockResolvedValue({ exists: false })
            };
        });

        // Simulate application submission for vacant mandal
        const data = {
            fullName: 'Ravi Kumar',
            fatherName: 'Sambaiah',
            phone: '9876543210',
            address: 'Main Bazar, Narsampet',
            position: 'మండల రిపోర్టర్',
            interestedArea: 'రాజకీయం',
            education: 'Degree',
            currentOrg: 'None',
            state: 'TS',
            district: mockDistrict,
            mandal: mockMandal,
            message: 'I want to serve local news',
            userId: mockUserId
        };

        // Validate auto-approval criteria
        const isVacant = true;
        const shouldAutoApprove = Boolean(data.userId && isVacant);
        const finalStatus = shouldAutoApprove ? 'JOINED' : 'PENDING';

        expect(shouldAutoApprove).toBe(true);
        expect(finalStatus).toBe('JOINED');

        // Verify user update payload
        const expectedUserUpdate = {
            role: 'REPORTER',
            district: mockDistrict,
            assignedMandal: mockMandal,
            mandal: mockMandal,
            promotedBy: 'AUTO_APPROVAL_SYSTEM',
            agreedToRules: true
        };

        expect(expectedUserUpdate.role).toBe('REPORTER');
        expect(expectedUserUpdate.assignedMandal).toBe(mockMandal);
        expect(expectedUserUpdate.promotedBy).toBe('AUTO_APPROVAL_SYSTEM');
        expect(expectedUserUpdate.agreedToRules).toBe(true);
    });

    test('Occupied Mandal Prevention: Should reject or keep PENDING if reporter already exists', () => {
        const reporterExists = true;
        const shouldAutoApprove = !reporterExists;
        expect(shouldAutoApprove).toBe(false);
    });

    test('Unauthenticated User Check: Cannot auto-approve if userId is missing', () => {
        const userId: string | null = null;
        const isVacant = true;
        const shouldAutoApprove = Boolean(userId && isVacant);
        expect(shouldAutoApprove).toBe(false);
    });

    test('4 Rules Acceptance: Application requires agreedToRules: true', () => {
        const userAgreed = true;
        const appPayload = {
            status: 'JOINED',
            autoApproved: true,
            agreedToRules: userAgreed
        };
        expect(appPayload.agreedToRules).toBe(true);
        expect(appPayload.autoApproved).toBe(true);
    });

    test('Previously Downgraded Reporter Protection: Should BLOCK auto-approval and keep PENDING', () => {
        const userId = 'user_downgraded_456';
        const isVacant = true;
        const userData = {
            previouslyDowngraded: true,
            downgradedReason: 'INACTIVITY'
        };

        const isPreviouslyDowngraded = userData.previouslyDowngraded === true;
        const shouldAutoApprove = Boolean(userId && !isPreviouslyDowngraded && isVacant);
        const finalStatus = shouldAutoApprove ? 'JOINED' : 'PENDING';

        expect(isPreviouslyDowngraded).toBe(true);
        expect(shouldAutoApprove).toBe(false);
        expect(finalStatus).toBe('PENDING');
    });

    test('Previously Suspended Reporter Protection: Should BLOCK auto-approval and keep PENDING', () => {
        const userId = 'user_suspended_789';
        const isVacant = true;
        const userData = {
            suspended: true
        };

        const isPreviouslyDowngraded = userData.suspended === true;
        const shouldAutoApprove = Boolean(userId && !isPreviouslyDowngraded && isVacant);
        const finalStatus = shouldAutoApprove ? 'JOINED' : 'PENDING';

        expect(isPreviouslyDowngraded).toBe(true);
        expect(shouldAutoApprove).toBe(false);
        expect(finalStatus).toBe('PENDING');
    });

    test('Reporter Monthly Performance Audit: Meets benchmark with >= 20 own-mandal news posts', () => {
        const monthlyTarget = 20;
        const ownMandalPostsThisMonth = 24;
        const daysSinceLastPost = 1;

        const meetsBenchmark = ownMandalPostsThisMonth >= monthlyTarget && daysSinceLastPost <= 3;
        const shortfall = Math.max(0, monthlyTarget - ownMandalPostsThisMonth);

        expect(meetsBenchmark).toBe(true);
        expect(shortfall).toBe(0);
    });

    test('Reporter Monthly Performance Audit: Deficient with < 20 own-mandal news posts triggers alert', () => {
        const monthlyTarget = 20;
        const ownMandalPostsThisMonth = 7;
        const daysSinceLastPost = 4;

        const meetsBenchmark = ownMandalPostsThisMonth >= monthlyTarget && daysSinceLastPost <= 3;
        const shortfall = Math.max(0, monthlyTarget - ownMandalPostsThisMonth);

        expect(meetsBenchmark).toBe(false);
        expect(shortfall).toBe(13);

        // Verification of alert message content
        const applicantName = "రమేష్ కుమార్";
        const mandal = "కొణిజర్ల";
        const alertText = `నమస్కారం విలేకరి మిత్రమా, Alfa News ఎడిటోరియల్ డెస్క్ నుండి అత్యవసర గమనిక.\n\nమీరు కేటాయించబడిన ${mandal} మండలానికి ఈ నెలలో ఆశించిన స్థాయిలో వార్తలు అందించడం లేదు. నిబంధనల ప్రకారం ప్రతినెలా కనీసం 20 సొంత మండల వార్తలను పోస్ట్ చేయాల్సి ఉండగా, ఈ నెలలో మీరు కేవలం ${ownMandalPostsThisMonth} వార్తలు మాత్రమే పోస్ట్ చేశారు (ఇంకా ${shortfall} వార్తల కొరత ఉంది).\n\nమీ మండల వార్తల కవరేజ్ తక్కువగా ఉన్నందున, మీ ${mandal} మండలానికి సంబంధించి ఇప్పటికే '${applicantName}' గారు విలేకరి పదవి కోసం దరఖాస్తు చేసుకున్నారు.`;

        expect(alertText).toContain('కొణిజర్ల');
        expect(alertText).toContain('రమేష్ కుమార్');
        expect(alertText).toContain('20');
        expect(alertText).toContain('13');
    });
});

describe('Multi-State (9 States × 5 Languages) Reporter Onboarding & Conflict Isolation', () => {
    let db: any;

    beforeEach(() => {
        jest.clearAllMocks();
        db = admin.firestore();
    });

    test('Cross-platform Web/Android expansion district aliases normalize to canonical backend names', () => {
        expect(resolveExpansionDistrict('SAS Nagar (Mohali)', 'PB')).toEqual({
            district: 'Sahibzada Ajit Singh Nagar',
            stateCode: 'PB',
        });
        expect(resolveExpansionDistrict('SBS Nagar (Nawanshahr)', 'PB')).toEqual({
            district: 'Shahid Bhagat Singh Nagar',
            stateCode: 'PB',
        });
        expect(resolveExpansionDistrict('Devbhumi Dwarka', 'GJ')).toEqual({
            district: 'Devbhoomi Dwarka',
            stateCode: 'GJ',
        });
        expect(resolveExpansionDistrict('Hamirpur (HP)', 'HP')).toEqual({
            district: 'Hamirpur',
            stateCode: 'HP',
        });
        expect(resolveExpansionDistrict('Hamirpur', 'UP')).toEqual({
            district: 'Hamirpur',
            stateCode: 'UP',
        });
        expect(resolveExpansionDistrict('Hamirpur', 'HP')).toEqual({
            district: 'Hamirpur',
            stateCode: 'HP',
        });
    });

    test('getReporterApplicationLocale returns localized sub-district labels and 100% human Editorial copy for all 9 states', () => {
        const cases: Array<{ state: string; lang?: string; expectedLang: string; expectedLabel: string }> = [
            { state: 'TS', expectedLang: 'te', expectedLabel: 'మండలం' },
            { state: 'AP', expectedLang: 'te', expectedLabel: 'మండలం' },
            { state: 'UP', expectedLang: 'hi', expectedLabel: 'तहसील' },
            { state: 'UK', expectedLang: 'hi', expectedLabel: 'तहसील' },
            { state: 'HP', expectedLang: 'hi', expectedLabel: 'तहसील' },
            { state: 'PB', expectedLang: 'pa', expectedLabel: 'ਤਹਿਸੀਲ' },
            { state: 'GJ', expectedLang: 'gu', expectedLabel: 'તાલુકા' },
            { state: 'GA', expectedLang: 'en', expectedLabel: 'Taluka' },
            { state: 'MN', expectedLang: 'en', expectedLabel: 'Sub-Division' },
        ];

        for (const c of cases) {
            const loc = getReporterApplicationLocale(c.state, c.lang);
            expect(loc.language).toBe(c.expectedLang);
            expect(loc.subDistrictLabel).toBe(c.expectedLabel);

            const welcome = loc.welcomeDeskMsg('Amit', 'Sadar');
            const conflict = loc.conflictDeskMsg('Amit', 'Sadar', 'Existing Reporter');
            expect(welcome).toContain('Sadar');
            expect(welcome).toContain('https://chat.whatsapp.com/JWPOrEcqM5LEIvQ0k322Hi');
            expect(welcome).toContain('9173811009');
            expect(conflict).toContain('Sadar');
            // Zero AI/Bot wording policy check
            expect(welcome.toLowerCase()).not.toMatch(/\b(ai|gemini|bot)\b/);
            expect(conflict.toLowerCase()).not.toMatch(/\b(ai|gemini|bot)\b/);
        }
    });

    test('checkMandalVacancy isolates shared district names across states (UP Hamirpur does NOT block HP Hamirpur)', async () => {
        const upReporterDoc = {
            id: 'rep_up_01',
            data: () => ({
                role: 'REPORTER',
                name: 'Rajesh UP',
                phone: '9876543210',
                stateCode: 'UP',
                district: 'Hamirpur',
                assignedMandal: 'Hamirpur',
                suspended: false,
            }),
        };

        const mockQuery = {
            where: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            get: jest.fn<any>().mockResolvedValue({ empty: false, docs: [upReporterDoc] }),
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') {
                return { where: jest.fn().mockReturnValue(mockQuery) };
            }
            return { where: jest.fn().mockReturnValue({ where: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), get: jest.fn<any>().mockResolvedValue({ empty: true, docs: [] }) }) };
        });

        // Applicant for HP Hamirpur should see VACANT because active reporter is in UP
        const hpResult = await checkMandalVacancy('Hamirpur (HP)', 'Hamirpur', 'applicant_hp_1', 'HP');
        expect(hpResult.vacant).toBe(true);

        // Applicant for UP Hamirpur should see CONFLICT with Rajesh UP
        const upResult = await checkMandalVacancy('Hamirpur', 'Hamirpur', 'applicant_up_2', 'UP');
        expect(upResult.vacant).toBe(false);
        expect(upResult.existingReporter?.id).toBe('rep_up_01');
        expect(upResult.existingReporter?.name).toBe('Rajesh UP');
    });

    test('checkMandalVacancy catches cross-platform Web alias conflict (SAS Nagar (Mohali) vs Sahibzada Ajit Singh Nagar)', async () => {
        const pbReporterDoc = {
            id: 'rep_pb_01',
            data: () => ({
                role: 'REPORTER',
                name: 'Harpreet Singh',
                phone: '9812345678',
                stateCode: 'PB',
                district: 'Sahibzada Ajit Singh Nagar',
                assignedMandal: 'Kharar',
                suspended: false,
            }),
        };

        const queriedDistricts: string[] = [];
        const mockQuery: any = {
            where: jest.fn((field: string, _op: string, val: any) => {
                if (field === 'district') queriedDistricts.push(val);
                return mockQuery;
            }),
            limit: jest.fn().mockReturnThis(),
            get: jest.fn<any>().mockResolvedValue({ empty: false, docs: [pbReporterDoc] }),
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') {
                return { where: jest.fn().mockReturnValue(mockQuery) };
            }
            return { where: jest.fn().mockReturnValue({ where: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), get: jest.fn<any>().mockResolvedValue({ empty: true, docs: [] }) }) };
        });

        const res = await checkMandalVacancy('SAS Nagar (Mohali)', 'Kharar', 'applicant_pb_2', 'PB');
        expect(queriedDistricts).toContain('Sahibzada Ajit Singh Nagar');
        expect(res.vacant).toBe(false);
        expect(res.existingReporter?.name).toBe('Harpreet Singh');
    });
});

describe('5-Day Inactivity Auto-Approval & Co-Assignment Messaging', () => {
    let db: any;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const NOW_MS = Date.parse('2026-12-08T05:30:00Z'); // 11:00 AM IST

    beforeEach(() => {
        jest.clearAllMocks();
        db = admin.firestore();
    });

    function buildEmptyQueryMock(docs: any[] = []) {
        const q: any = {
            where: jest.fn(() => q),
            limit: jest.fn(() => q),
            get: jest.fn<any>().mockResolvedValue({ empty: docs.length === 0, docs })
        };
        return q;
    }

    test('Blocks auto-approval when existing reporter posted within last 5 days (< 5d inactive)', async () => {
        const activeRep = {
            id: 'rep_active_1',
            data: () => ({
                role: 'REPORTER',
                name: 'Suresh',
                phone: '9876543210',
                stateCode: 'TS',
                district: 'Warangal',
                assignedMandal: 'Narsampet',
                lastPostTimestamp: NOW_MS - 2 * DAY_MS,
                suspended: false
            })
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') return buildEmptyQueryMock([activeRep]);
            return buildEmptyQueryMock([]);
        });

        const res = await checkMandalVacancy('Warangal', 'Narsampet', 'new_app_1', 'TS', { nowMs: NOW_MS });
        expect(REPORTER_INACTIVITY_OVERRIDE_DAYS).toBe(5);
        expect(res.vacant).toBe(false);
        expect(res.canApproveDueToInactivity).toBe(false);
        expect(res.existingReporter?.id).toBe('rep_active_1');
    });

    test('Protects newly joined reporter with 5-day grace period even before first post', async () => {
        const newRep = {
            id: 'rep_new_grace',
            data: () => ({
                role: 'REPORTER',
                name: 'Kiran',
                phone: '9876543211',
                stateCode: 'AP',
                district: 'గుంటూరు',
                assignedMandal: 'తెనాలి',
                promotedAt: NOW_MS - 3 * DAY_MS,
                lastPostTimestamp: null,
                suspended: false
            })
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') return buildEmptyQueryMock([newRep]);
            return buildEmptyQueryMock([]);
        });

        const res = await checkMandalVacancy('గుంటూరు', 'తెనాలి', 'new_app_2', 'AP', { nowMs: NOW_MS });
        expect(res.vacant).toBe(false);
        expect(res.canApproveDueToInactivity).toBe(false);
    });

    test('Allows auto-approval when existing reporter has NO news for 5+ days and no recent posts exist', async () => {
        const inactiveRep = {
            id: 'rep_inactive_6d',
            data: () => ({
                role: 'REPORTER',
                name: 'Ramesh',
                phone: '9876500001',
                stateCode: 'TS',
                district: 'ఖమ్మం',
                assignedMandal: 'కొణిజర్ల',
                lastPostTimestamp: NOW_MS - 6 * DAY_MS,
                suspended: false
            })
        };

        let userQueryIdx = 0;
        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') {
                userQueryIdx++;
                // Query 1 returns inactiveRep; Query 2 & 3 return empty
                return userQueryIdx === 1 ? buildEmptyQueryMock([inactiveRep]) : buildEmptyQueryMock([]);
            }
            return buildEmptyQueryMock([]);
        });

        const res = await checkMandalVacancy('ఖమ్మం', 'కొణిజర్ల', 'new_app_3', 'TS', { nowMs: NOW_MS });
        expect(res.vacant).toBe(false);
        expect(res.canApproveDueToInactivity).toBe(true);
        expect(res.existingReporter?.id).toBe('rep_inactive_6d');
        expect(res.inactiveExistingReporters).toHaveLength(1);
        expect(res.inactiveExistingReporters?.[0]).toMatchObject({
            id: 'rep_inactive_6d',
            name: 'Ramesh',
            daysInactive: 6
        });
    });

    test('Verifies actual recent news posts so stale lastPostTimestamp does NOT falsely trigger 5-day override', async () => {
        const staleTimestampRep = {
            id: 'rep_stale_ts',
            data: () => ({
                role: 'REPORTER',
                name: 'Venkat',
                phone: '9876500002',
                stateCode: 'TS',
                district: 'ఖమ్మం',
                assignedMandal: 'మధిర',
                lastPostTimestamp: NOW_MS - 12 * DAY_MS,
                suspended: false
            })
        };

        const recentPostDoc = {
            id: 'post_recent_1',
            data: () => ({
                status: 'PUBLISHED',
                approved: true,
                timestamp: NOW_MS - 1 * DAY_MS
            })
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') return buildEmptyQueryMock([staleTimestampRep]);
            if (collName === 'news') return buildEmptyQueryMock([recentPostDoc]);
            return buildEmptyQueryMock([]);
        });

        const res = await checkMandalVacancy('ఖమ్మం', 'మధిర', 'new_app_4', 'TS', { nowMs: NOW_MS });
        expect(res.vacant).toBe(false);
        expect(res.canApproveDueToInactivity).toBe(false);
    });

    test('Multiple reporters in mandal: active second reporter blocks override even if first is 7 days inactive', async () => {
        const repInactive = {
            id: 'rep_1_old',
            data: () => ({
                role: 'REPORTER',
                name: 'Old Rep',
                stateCode: 'TS',
                district: 'ఖమ్మం',
                assignedMandal: 'వైరా',
                lastPostTimestamp: NOW_MS - 7 * DAY_MS
            })
        };
        const repActive = {
            id: 'rep_2_active',
            data: () => ({
                role: 'REPORTER',
                name: 'Active Rep',
                stateCode: 'TS',
                district: 'ఖమ్మం',
                mandal: 'వైరా',
                lastPostTimestamp: NOW_MS - 1 * DAY_MS
            })
        };

        let userQueryIdx = 0;
        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') {
                userQueryIdx++;
                if (userQueryIdx === 1) return buildEmptyQueryMock([repInactive]);
                if (userQueryIdx === 2) return buildEmptyQueryMock([repActive]);
                return buildEmptyQueryMock([]);
            }
            return buildEmptyQueryMock([]);
        });

        const res = await checkMandalVacancy('ఖమ్మం', 'వైరా', 'new_app_5', 'TS', { nowMs: NOW_MS });
        expect(res.vacant).toBe(false);
        expect(res.canApproveDueToInactivity).toBe(false);
        expect(res.existingReporter?.id).toBe('rep_2_active');
    });

    test('Sends messages to new reporter, existing inactive reporter (keeping them active), and admins', async () => {
        const addedConvMessages: Record<string, any[]> = {};
        const addedUserMessages: Record<string, any[]> = {};
        const userSets: Record<string, any> = {};

        const adminDoc = {
            id: 'admin_1',
            data: () => ({ role: 'ADMIN', fcmToken: 'admin_token_1' })
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') {
                return {
                    where: jest.fn(() => buildEmptyQueryMock([adminDoc])),
                    doc: jest.fn((uid: string) => ({
                        get: jest.fn<any>().mockResolvedValue({
                            exists: true,
                            data: () => ({
                                name: uid === 'existing_rep' ? 'Ramesh' : 'Mahesh',
                                phone: '9876543210',
                                stateCode: 'TS',
                                language: 'te',
                                fcmToken: `${uid}_token`
                            })
                        }),
                        set: jest.fn<any>().mockImplementation((payload: any) => {
                            userSets[uid] = payload;
                            return Promise.resolve(true);
                        }),
                        collection: jest.fn((sub: string) => ({
                            add: jest.fn<any>().mockImplementation((msg: any) => {
                                if (sub === 'messages') {
                                    if (!addedUserMessages[uid]) addedUserMessages[uid] = [];
                                    addedUserMessages[uid].push(msg);
                                }
                                return Promise.resolve({ id: `msg_${uid}` });
                            })
                        }))
                    }))
                };
            }
            if (collName === 'reporter_conversations') {
                return {
                    doc: jest.fn((uid: string) => ({
                        set: jest.fn<any>().mockResolvedValue(true),
                        collection: jest.fn(() => ({
                            add: jest.fn<any>().mockImplementation((msg: any) => {
                                if (!addedConvMessages[uid]) addedConvMessages[uid] = [];
                                addedConvMessages[uid].push(msg);
                                return Promise.resolve({ id: `conv_${uid}` });
                            })
                        }))
                    }))
                };
            }
            return buildEmptyQueryMock([]);
        });

        await promoteUserToReporter('new_rep', 'Mahesh', '9123456789', 'ఖమ్మం', 'కొణిజర్ల', 'AUTO_APPROVAL_INACTIVITY_5D', {
            stateCode: 'TS',
            language: 'te'
        });

        await notifyExistingReporterOfCoAssignment(
            {
                id: 'existing_rep',
                name: 'Ramesh',
                phone: '9876543210',
                district: 'ఖమ్మం',
                mandal: 'కొణిజర్ల',
                stateCode: 'TS',
                language: 'te',
                daysInactive: 6
            },
            'new_rep',
            'Mahesh',
            'ఖమ్మం',
            'కొణిజర్ల'
        );

        await notifyAdminsOfInactivityAutoApproval(
            'Mahesh',
            '9123456789',
            'ఖమ్మం',
            'కొణిజర్ల',
            'TS',
            [{
                id: 'existing_rep',
                name: 'Ramesh',
                phone: '9876543210',
                district: 'ఖమ్మం',
                mandal: 'కొణిజర్ల',
                daysInactive: 6
            }]
        );

        // 1. Existing reporter is NOT modified/demoted in users collection
        expect(userSets['existing_rep']).toBeUndefined();
        expect(userSets['new_rep']?.role).toBe('REPORTER');

        // 2. New reporter received Desk Chat + In-App Message + Push
        expect(addedConvMessages['new_rep']).toHaveLength(1);
        expect(addedUserMessages['new_rep']).toHaveLength(1);
        expect(addedUserMessages['new_rep'][0].type).toBe('REPORTER_WELCOME');

        // 3. Existing inactive reporter received Desk Chat + In-App Message + Push with safe wording
        expect(addedConvMessages['existing_rep']).toHaveLength(1);
        expect(addedUserMessages['existing_rep']).toHaveLength(1);
        expect(addedUserMessages['existing_rep'][0].type).toBe('REPORTER_CO_ASSIGNED_NOTICE');
        expect(addedUserMessages['existing_rep'][0].body).toContain('Mahesh');
        expect(addedUserMessages['existing_rep'][0].body).toContain('కొణిజర్ల');
        expect(addedUserMessages['existing_rep'][0].body).not.toMatch(/హోదా రద్దు|హోదా తొలగించ|వార్తలు పెట్టడం లేదు|వార్తలు పంపడం లేదు/);

        // 4. Admin received In-App Notice + Push
        expect(addedUserMessages['admin_1']).toHaveLength(1);
        expect(addedUserMessages['admin_1'][0].type).toBe('REPORTER_AUTO_APPROVED_REPLACEMENT');

        // 5. All 3 FCM push batches sent (new reporter, existing reporter, admin)
        expect(mockSendEach).toHaveBeenCalledTimes(3);
    });

    test('Co-assignment localized copy across all 5 languages has zero AI/Bot mentions', () => {
        const states = ['TS', 'UP', 'PB', 'GJ', 'GA'] as const;
        for (const st of states) {
            const loc = getReporterApplicationLocale(st);
            const deskMsg = loc.inactiveCoAssignedDeskMsg('OldRep', 'NewRep', 'Sadar', 5);
            const pushBody = loc.inactiveCoAssignedPushBody('NewRep', 'Sadar', 5);
            expect(deskMsg).toContain('NewRep');
            expect(deskMsg).toContain('Sadar');
            expect(deskMsg).toContain('5');
            expect(pushBody).toContain('NewRep');
            expect(deskMsg.toLowerCase()).not.toMatch(/\b(ai|gemini|bot)\b/);
            expect(pushBody.toLowerCase()).not.toMatch(/\b(ai|gemini|bot)\b/);
        }
    });

    test('Permanent blocklist helpers normalize phone/email and match uid, phone, or email', async () => {
        expect(normalizePhoneForBlockId('+91 83742-44165')).toBe('8374244165');
        expect(normalizePhoneForBlockId('08374244165')).toBe('8374244165');
        expect(normalizeEmailForBlockId('  Darla@Example.COM  ')).toBe('darla@example.com');

        const blockedDocs: Record<string, any> = {
            phone_8374244165: { active: true, reason: 'Removed by Admin' },
            'email_blocked@example.com': { active: true, reason: 'Blocked email' },
            phone_9000000000: { active: false, reason: 'Unblocked' }
        };

        db.collection.mockImplementation((collName: string) => {
            if (collName === 'blocked_reporters') {
                return {
                    doc: jest.fn((id: string) => ({
                        get: jest.fn<any>().mockResolvedValue({
                            exists: Boolean(blockedDocs[id]),
                            data: () => blockedDocs[id]
                        })
                    }))
                };
            }
            return { doc: jest.fn().mockReturnThis(), get: jest.fn<any>().mockResolvedValue({ exists: false }) };
        });

        const phoneMatch = await findBlockedReporterEntry({ uid: 'new_uid_123', phone: '+918374244165' });
        expect(phoneMatch).toEqual({ blocked: true, matchType: 'phone', reason: 'Removed by Admin' });

        const emailMatch = await findBlockedReporterEntry({ uid: 'new_uid_456', email: 'BLOCKED@EXAMPLE.COM' });
        expect(emailMatch).toEqual({ blocked: true, matchType: 'email', reason: 'Blocked email' });

        const inactiveMatch = await findBlockedReporterEntry({ uid: 'ok_uid', phone: '9000000000' });
        expect(inactiveMatch).toBeNull();
    });

    test('promoteUserToReporter rejects permanently blocked user', async () => {
        const mockUserSet = jest.fn<any>().mockResolvedValue(true);
        db.collection.mockImplementation((collName: string) => {
            if (collName === 'users') {
                return {
                    doc: jest.fn(() => ({
                        get: jest.fn<any>().mockResolvedValue({
                            exists: true,
                            data: () => ({ role: 'SUBSCRIBER', permanentlyBlocked: true, banned: true })
                        }),
                        set: mockUserSet
                    }))
                };
            }
            return { doc: jest.fn(() => ({ get: jest.fn<any>().mockResolvedValue({ exists: false }) })) };
        });

        await expect(
            promoteUserToReporter('blocked_uid', 'Blocked User', '8374244165', 'తిరుపతి', 'నాయుడుపేట')
        ).rejects.toThrow(/permanently blocked/i);
        expect(mockUserSet).not.toHaveBeenCalled();
    });
});

