import { describe, test, expect, jest, beforeEach } from '@jest/globals';

const mockRunWithAIFallback = jest.fn<any>();

jest.mock('firebase-admin', () => {
    const mockFirestore: any = jest.fn(() => ({
        collection: jest.fn(() => ({
            doc: jest.fn(() => ({
                get: jest.fn(),
                update: jest.fn(),
            })),
        })),
    }));
    mockFirestore.FieldValue = {
        serverTimestamp: jest.fn(() => 'MOCK_TS'),
        increment: jest.fn((n: number) => `INC_${n}`),
        delete: jest.fn(() => 'MOCK_DEL'),
    };
    return {
        apps: [{}],
        initializeApp: jest.fn(),
        firestore: mockFirestore,
    };
});

jest.mock('./utils', () => {
    const actual = jest.requireActual('./utils') as any;
    return {
        ...actual,
        runWithAIFallback: (...args: any[]) => mockRunWithAIFallback(...args),
    };
});

import {
    resolvePipelineLanguage,
    getEditorialCopy,
    isValidTargetScript,
    performMultiLanguageAIProcessing,
} from './multilang_ai';
import { ALL_LANGUAGE_CODES } from './editions';

describe('Multi-Language Pan-India Pipeline (13 Languages)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('resolvePipelineLanguage enforces edition-bound language rules across all 13 collections', () => {
        expect(resolvePipelineLanguage('news', { stateCode: 'AP', language: 'hi' })).toBe('te');
        expect(resolvePipelineLanguage('news_hi', { stateCode: 'UP', language: 'te' })).toBe('hi');
        expect(resolvePipelineLanguage('news_pa', { stateCode: 'PB', language: 'te' })).toBe('pa');
        expect(resolvePipelineLanguage('news_gu', { stateCode: 'GJ', language: 'hi' })).toBe('gu');
        expect(resolvePipelineLanguage('news_en', { stateCode: 'GA', language: 'en' })).toBe('en');
        expect(resolvePipelineLanguage('news_ta', { stateCode: 'TN', language: 'te' })).toBe('ta');
        expect(resolvePipelineLanguage('news_kn', { stateCode: 'KA', language: 'te' })).toBe('kn');
        expect(resolvePipelineLanguage('news_ml', { stateCode: 'KL', language: 'en' })).toBe('ml');
        expect(resolvePipelineLanguage('news_mr', { stateCode: 'MH', language: 'en' })).toBe('mr');
        expect(resolvePipelineLanguage('news_bn', { stateCode: 'WB', language: 'hi' })).toBe('bn');
        expect(resolvePipelineLanguage('news_or', { stateCode: 'OD', language: 'hi' })).toBe('or');
        expect(resolvePipelineLanguage('news_as', { stateCode: 'AS', language: 'en' })).toBe('as');
        expect(resolvePipelineLanguage('news_ur', { stateCode: 'JK', language: 'hi' })).toBe('ur');
    });

    test('isValidTargetScript validates all 12 expansion scripts and blocks Telugu/foreign script leakage', () => {
        expect(isValidTargetScript('लखनऊ में किसानों के लिए नई योजना शुरू', 'hi')).toBe(true);
        expect(isValidTargetScript('ਅੰਮ੍ਰਿਤਸਰ ਵਿੱਚ ਕਿਸਾਨਾਂ ਲਈ ਨਵੀਂ ਯੋਜਨਾ', 'pa')).toBe(true);
        expect(isValidTargetScript('અમદાવાદમાં ખેડૂતો માટે નવી યોજના', 'gu')).toBe(true);
        expect(isValidTargetScript('Panaji municipal council approves road repair', 'en')).toBe(true);
        expect(isValidTargetScript('சென்னையில் மெட்ரோ ரயில் விரிவாக்கம் தொடக்கம்', 'ta')).toBe(true);
        expect(isValidTargetScript('ಬೆಂಗಳೂರಿನಲ್ಲಿ ಹೊಸ ಮೆಟ್ರೋ ಮಾರ್ಗ ಆರಂಭ', 'kn')).toBe(true);
        expect(isValidTargetScript('കൊച്ചിയിൽ പുതിയ ജല മെട്രോ സർവീസ് തുടങ്ങി', 'ml')).toBe(true);
        expect(isValidTargetScript('मुंबईत नवीन सागरी महामार्ग खुला झाला', 'mr')).toBe(true);
        expect(isValidTargetScript('কলকাতায় মেট্রো সম্প্রসারণের নতুন উদ্যোগ', 'bn')).toBe(true);
        expect(isValidTargetScript('ଭୁବନେଶ୍ୱରରେ ନୂତନ ପାନୀୟ ଜଳ ପ୍ରକଳ୍ପ ଆରମ୍ଭ', 'or')).toBe(true);
        expect(isValidTargetScript('গুৱাহাটীত নতুন দলং নিৰ্মাণৰ কাম আৰম্ভ', 'as')).toBe(true);
        expect(isValidTargetScript('سری نگر میں سیاحت کے فروغ کے لیے نیا منصوبہ', 'ur')).toBe(true);

        // Cross-script leakage must be blocked
        expect(isValidTargetScript('అమరావతిలో తాజా వార్త తెలుగులో', 'hi')).toBe(false);
        expect(isValidTargetScript('అమరావతిలో తాజా వార్త తెలుగులో', 'ta')).toBe(false);
        expect(isValidTargetScript('అమరావతిలో తాజా వార్త తెలుగులో', 'ur')).toBe(false);
        expect(isValidTargetScript('சென்னையில் புதிய திட்டம்', 'kn')).toBe(false);
        expect(isValidTargetScript('लखनऊ में नई योजना शुरू', 'bn')).toBe(false);
    });

    test('getEditorialCopy preserves 100% human editorial appearance with zero AI/bot terms across all 13 languages', () => {
        const forbidden = /\b(ai|gemini|bot|automatic)\b|ఏఐ|బాట్|జెమిని/i;
        for (const lang of ALL_LANGUAGE_CODES) {
            const copy = getEditorialCopy(lang);
            Object.values(copy).forEach((text) => {
                expect(String(text).trim().length).toBeGreaterThan(0);
                expect(forbidden.test(String(text))).toBe(false);
            });
        }
    });

    test('performMultiLanguageAIProcessing normalizes Hindi output with localized map & accident safety shield', async () => {
        mockRunWithAIFallback.mockImplementation(async (callback: any) => {
            const fakeAiClient = {
                models: {
                    generateContent: async () => ({
                        text: JSON.stringify([
                            {
                                headline: 'लखनऊ हाईवे पर सड़क हादसे में दो लोग घायल',
                                content: 'लखनऊ के पास राष्ट्रीय राजमार्ग पर आज सुबह दो वाहनों की टक्कर में दो यात्री घायल हो गए जिन्हें अस्पताल पहुंचाया गया।',
                                fullStoryLocal: '',
                                headlineEn: 'Two injured in road accident on Lucknow highway',
                                contentEn: 'Two passengers were injured in a collision on the highway near Lucknow this morning and shifted to hospital.',
                                notificationTitle: 'लखनऊ हाईवे पर हादसा',
                                location: 'Lucknow Sadar',
                                refinedCategory: 'LOCAL',
                                tags: ['Lucknow', 'UPNews'],
                                entities: { people: [], organizations: ['UP Police'], locations: ['Lucknow'] },
                                isSafeForYouTube: true,
                                rejectionReason: 'Graphic road accident scene',
                                isDuplicate: true,
                                duplicateOfPostId: null,
                                isGraphicOrBloody: false,
                                isSensitiveVictimOrMinor: false,
                                qualityScore: 7.8,
                                vocalContent: 'लखनऊ के पास सड़क हादसे में दो लोग घायल हुए हैं।',
                            },
                        ]),
                    }),
                },
            };
            return callback(fakeAiClient, 'gemini-2.5-flash');
        });

        const results = await performMultiLanguageAIProcessing({
            collectionName: 'news_hi',
            headline: 'लखनऊ रोड एक्सीडेंट खबर',
            content: 'लखनऊ हाईवे पर दो गाड़ियों की टक्कर हुई।',
            actualPostData: {
                stateCode: 'UP',
                district: 'Lucknow',
                language: 'hi',
                isReporter: true,
                mediaType: 'IMAGE',
                mediaTypes: ['IMAGE'],
            },
            recentStories: [],
            postId: 'hi_test_1',
            calculateTextSimilarity: () => 0,
            isApprovalRemark: () => false,
        });

        expect(results).toHaveLength(1);
        const story = results[0];
        expect(story.language).toBe('hi');
        expect(story.stateCode).toBe('UP');
        expect(story.headline.hi).toBe('लखनऊ हाईवे पर सड़क हादसे में दो लोग घायल');
        expect(story.headline.local).toBe('लखनऊ हाईवे पर सड़क हादसे में दो लोग घायल');
        expect(story.headline.telugu).toBe('');
        expect(story.isDuplicate).toBe(false);
        expect(story.rejectionReason).toBe('');
        expect(story.isGraphicOrBloody).toBe(true);
        expect(story.aiProcessed).toBe(true);
    });
});
