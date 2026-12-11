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

describe('Multi-Language AI Pipeline (Hindi, Punjabi, Gujarati, English)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('resolvePipelineLanguage enforces edition-bound language rules', () => {
        expect(resolvePipelineLanguage('news', { stateCode: 'AP', language: 'hi' })).toBe('te');
        expect(resolvePipelineLanguage('news_hi', { stateCode: 'UP', language: 'te' })).toBe('hi');
        expect(resolvePipelineLanguage('news_hi', { stateCode: 'UK', language: 'hi' })).toBe('hi');
        expect(resolvePipelineLanguage('news_pa', { stateCode: 'PB', language: 'te' })).toBe('pa');
        expect(resolvePipelineLanguage('news_gu', { stateCode: 'GJ', language: 'hi' })).toBe('gu');
        expect(resolvePipelineLanguage('news_en', { stateCode: 'GA', language: 'en' })).toBe('en');
    });

    test('isValidTargetScript validates target script and blocks Telugu script leakage', () => {
        expect(isValidTargetScript('लखनऊ में किसानों के लिए नई योजना शुरू', 'hi')).toBe(true);
        expect(isValidTargetScript('ਅੰਮ੍ਰਿਤਸਰ ਵਿੱਚ ਕਿਸਾਨਾਂ ਲਈ ਨਵੀਂ ਯੋਜਨਾ', 'pa')).toBe(true);
        expect(isValidTargetScript('અમદાવાદમાં ખેડૂતો માટે નવી યોજના', 'gu')).toBe(true);
        expect(isValidTargetScript('Panaji municipal council approves road repair', 'en')).toBe(true);

        // Telugu text must fail validation for non-Telugu expansion editions
        expect(isValidTargetScript('అమరావతిలో తాజా వార్త తెలుగులో', 'hi')).toBe(false);
        expect(isValidTargetScript('అమరావతిలో తాజా వార్త తెలుగులో', 'en')).toBe(false);
    });

    test('getEditorialCopy preserves 100% human editorial appearance with zero AI/bot terms', () => {
        const forbidden = /\b(ai|gemini|bot|automatic)\b|ఏఐ|బాట్|జెమిని/i;
        for (const lang of ['te', 'hi', 'pa', 'gu', 'en']) {
            const copy = getEditorialCopy(lang);
            Object.values(copy).forEach((text) => {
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
        // Duplicate without duplicateOfPostId must be rejected by server guard
        expect(story.isDuplicate).toBe(false);
        // Photo accident shield should clear false rejection and mark grayscale
        expect(story.rejectionReason).toBe('');
        expect(story.isGraphicOrBloody).toBe(true);
        expect(story.aiProcessed).toBe(true);
    });
});
