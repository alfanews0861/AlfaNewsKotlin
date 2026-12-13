import * as admin from "firebase-admin";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import * as nodemailer from "nodemailer";
import { ALL_NEWS_COLLECTIONS, getLocalizedField, NewsCollectionName } from "./editions";

const db = admin.firestore();

async function resolveReportedPost(
    postId: string,
    preferredCollection?: string | null
): Promise<{ postRef: admin.firestore.DocumentReference; postDoc: admin.firestore.DocumentSnapshot; collectionName: NewsCollectionName } | null> {
    const validPreferred = preferredCollection && (ALL_NEWS_COLLECTIONS as string[]).includes(preferredCollection)
        ? (preferredCollection as NewsCollectionName)
        : null;

    const searchOrder: NewsCollectionName[] = validPreferred
        ? [validPreferred, ...ALL_NEWS_COLLECTIONS.filter((c) => c !== validPreferred)]
        : ALL_NEWS_COLLECTIONS;

    for (const col of searchOrder) {
        const ref = db.collection(col).doc(postId);
        const snap = await ref.get();
        if (snap.exists) {
            return { postRef: ref, postDoc: snap, collectionName: col };
        }
    }
    return null;
}

/**
 * Report News Post - Cloud Function
 * Handles user reports on news articles.
 * When an article receives 3 or more reports:
 * 1. Automatically sets approved: false and status: "REPORTED_HIDDEN" (instant takedown from feeds)
 * 2. Sends an urgent HTML email notification to Admin (alfanews0861@gmail.com)
 * 3. Dispatches an FCM alert notification to the admin_alerts topic
 */
export const reportNewsPost = onCall({ secrets: ["EMAIL_USER", "EMAIL_PASS"] }, async (request) => {
    const { postId, reason, details, collectionName: requestedCollection } = request.data || {};

    if (!postId || typeof postId !== "string") {
        throw new HttpsError("invalid-argument", "Valid Post ID is required.");
    }
    if (!reason || typeof reason !== "string") {
        throw new HttpsError("invalid-argument", "Report reason is required.");
    }

    try {
        const resolved = await resolveReportedPost(postId, requestedCollection);
        if (!resolved) {
            throw new HttpsError("not-found", "News post not found.");
        }
        const { postRef, postDoc, collectionName } = resolved;

        const postData = postDoc.data() || {};
        const userId = request.auth?.uid || `guest_${(request.rawRequest.ip || "unknown").replace(/[^a-zA-Z0-9]/g, "_")}`;

        // 1. Prevent duplicate reports from the same user on this post
        const userReportRef = postRef.collection("reports").doc(userId);
        const existingReport = await userReportRef.get();

        if (existingReport.exists) {
            return {
                success: true,
                message: "మీరు ఇప్పటికే ఈ వార్తపై ఫిర్యాదు చేశారు.",
                alreadyReported: true
            };
        }

        // 2. Save user report document
        await userReportRef.set({
            userId,
            reason,
            details: details || "",
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        // 3. Atomically increment reportCount (and authReportCount if logged in)
        const isAuthUser = Boolean(request.auth?.uid);
        const updatePayload: any = {
            reportCount: admin.firestore.FieldValue.increment(1),
            lastReportedAt: admin.firestore.FieldValue.serverTimestamp()
        };
        if (isAuthUser) {
            updatePayload.authReportCount = admin.firestore.FieldValue.increment(1);
        }
        await postRef.update(updatePayload);

        // 4. Check total reports
        const updatedDoc = await postRef.get();
        const updatedData = updatedDoc.data() || {};
        const totalReports = updatedData.reportCount || 1;
        const authReports = updatedData.authReportCount || (isAuthUser ? 1 : 0);

        console.log(`[NEWS_REPORT] Post ${postId} reported by ${userId} (auth=${isAuthUser}). Reason: ${reason}. Total: ${totalReports}, Auth: ${authReports}`);

        // 5. Auto-Takedown Guard: Only verified authenticated users (>=5) trigger instant takedown.
        // If 3+ general reports, flag for urgent admin review while notifying admin.
        const shouldAutoTakedown = authReports >= 5;
        if (shouldAutoTakedown && updatedData.approved !== false) {
            console.warn(`[AUTO_TAKEDOWN] Post ${postId} reached ${authReports} authenticated reports. Hiding post and notifying admin...`);

            // Hide immediately
            await postRef.update({
                approved: false,
                status: "REPORTED_HIDDEN",
                reportedHiddenAt: admin.firestore.FieldValue.serverTimestamp(),
                hiddenReason: `Received ${authReports} verified user reports`
            });
        } else if (totalReports >= 3) {
            await postRef.update({
                needsAdminReview: true,
                flaggedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }

        const escapeHtml = (val: unknown): string =>
            String(val ?? "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#039;");

        const postLang = String(updatedData.language || "te").toLowerCase();
        const isPostHidden = shouldAutoTakedown || updatedData.approved === false;

        if (totalReports >= 3) {

            // Fetch report details for email (bounded to max 50 reads per Zero Egress Policy)
            const reportsSnapshot = await postRef.collection("reports").limit(50).get();
            const reportReasonsList = reportsSnapshot.docs
                .map((d, index) => {
                    const data = d.data();
                    const safeReason = escapeHtml(data.reason || "Unspecified");
                    const safeDetails = data.details ? ` (${escapeHtml(String(data.details).substring(0, 500))})` : "";
                    const safeUser = escapeHtml(data.userId || "anonymous");
                    return `<li><b>రిపోర్ట్ ${index + 1}:</b> ${safeReason}${safeDetails} - User: ${safeUser}</li>`;
                })
                .join("");

            const teluguHeadline = getLocalizedField(updatedData.headline, postLang) || "N/A";
            const teluguContent = getLocalizedField(updatedData.content, postLang) || "N/A";
            const reporterName = updatedData.reporter?.name || (typeof updatedData.reporter === "string" ? updatedData.reporter : "Unknown");
            const location = [updatedData.mandal, updatedData.district, updatedData.stateCode || updatedData.state].filter(Boolean).join(", ") || updatedData.location || "Unknown";

            const safeHeadline = escapeHtml(teluguHeadline);
            const safeContent = escapeHtml(teluguContent);
            const safeReporter = escapeHtml(reporterName);
            const safeLocation = escapeHtml(location);
            const safePostPath = escapeHtml(`${collectionName}/${postId}`);

            const alertBannerTitle = shouldAutoTakedown
                ? "⚠️ అభ్యంతరకర ఆర్టికల్ ఆటో-హైడ్ చేయబడింది"
                : "🚩 ఆర్టికల్ తక్షణ సమీక్ష కోసం ఫ్లాగ్ చేయబడింది";
            const alertBannerSub = shouldAutoTakedown
                ? `${authReports} వెరిఫైడ్ యూజర్ రిపోర్టులు వచ్చినందున ఈ ఆర్టికల్ ఫీడ్ నుండి తాత్కాలికంగా తొలగించబడింది`
                : `${totalReports} యూజర్ రిపోర్టులు అందాయి (వెరిఫైడ్: ${authReports}/5). తక్షణ ఎడిటోరియల్ సమీక్ష అవసరం.`;

            // Send Admin Alert Email
            if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
                try {
                    const transporter = nodemailer.createTransport({
                        service: "gmail",
                        auth: {
                            user: process.env.EMAIL_USER,
                            pass: process.env.EMAIL_PASS
                        }
                    });

                    const htmlEmail = `
                        <div style="font-family: Arial, sans-serif; max-width: 650px; border: 2px solid #dc2626; border-radius: 8px; overflow: hidden; margin: 0 auto;">
                            <div style="background-color: #dc2626; color: white; padding: 18px; text-align: center;">
                                <h2 style="margin: 0; font-size: 20px;">${alertBannerTitle}</h2>
                                <p style="margin: 5px 0 0 0; font-size: 14px;">${alertBannerSub}</p>
                            </div>
                            <div style="padding: 20px; color: #333333; line-height: 1.6;">
                                <div style="background-color: #fee2e2; border-left: 4px solid #dc2626; padding: 12px; margin-bottom: 16px; border-radius: 4px;">
                                    <strong>శీర్షిక (Headline):</strong> ${safeHeadline}
                                </div>
                                <p><strong>వార్తా వివరణ (Content):</strong><br/>${safeContent}</p>
                                <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
                                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                                    <tr><td style="padding: 6px 0; color: #6b7280;"><b>Post ID:</b></td><td>${safePostPath}</td></tr>
                                    <tr><td style="padding: 6px 0; color: #6b7280;"><b>రిపోర్టర్ / సోర్స్:</b></td><td>${safeReporter}</td></tr>
                                    <tr><td style="padding: 6px 0; color: #6b7280;"><b>ప్రాంతం (Location):</b></td><td>${safeLocation}</td></tr>
                                    <tr><td style="padding: 6px 0; color: #6b7280;"><b>మొత్తం రిపోర్టులు:</b></td><td><span style="color: #dc2626; font-weight: bold;">${totalReports} (Verified: ${authReports})</span></td></tr>
                                </table>
                                <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
                                <h4 style="margin: 10px 0 8px 0; color: #111827;">యూజర్లు తెలిపిన కారణాలు:</h4>
                                <ul style="margin: 0; padding-left: 20px; color: #4b5563;">
                                    ${reportReasonsList}
                                </ul>
                                <p style="font-size: 13px; color: #9ca3af; margin-top: 20px;">
                                    గమనిక: ఈ వార్తను మీరు అడ్మిన్ ప్యానెల్ లేదా ఫైర్‌బేస్ నుండి సమీక్షించి మళ్లీ అప్రూవ్ చేయవచ్చు లేదా శాశ్వతంగా తొలగించవచ్చు.
                                </p>
                            </div>
                        </div>
                    `;

                    const subjectPrefix = shouldAutoTakedown
                        ? `🚨 [Auto-Takedown Alert] ${authReports} Verified Reports`
                        : `🚩 [Review Flagged] ${totalReports} Reports Received`;

                    await transporter.sendMail({
                        from: process.env.EMAIL_USER,
                        to: "alfanews0861@gmail.com",
                        subject: `${subjectPrefix}: ${teluguHeadline.replace(/[\r\n]+/g, " ").substring(0, 50)}...`,
                        html: htmlEmail
                    });

                    console.log(`[ADMIN_ALERT_EMAIL] Alert email sent to alfanews0861@gmail.com for post ${postId}`);
                } catch (emailErr: any) {
                    console.error("[ADMIN_ALERT_EMAIL_ERROR] Failed to send email:", emailErr.message);
                }
            }

            // Send FCM Admin Push Notification to admin_alerts topic
            try {
                const adminPushMessage: admin.messaging.TopicMessage = {
                    topic: "admin_alerts",
                    notification: {
                        title: shouldAutoTakedown
                            ? `⚠️ ఆర్టికల్ ఆటో-హైడ్ చేయబడింది (${authReports} Verified Reports)`
                            : `🚩 ఆర్టికల్ రివ్యూ ఫ్లాగ్ (${totalReports} Reports)`,
                        body: teluguHeadline.substring(0, 100)
                    },
                    data: {
                        postId: postId,
                        collectionName: collectionName,
                        type: shouldAutoTakedown ? "REPORTED_TAKEDOWN" : "REPORTED_FLAGGED",
                        totalReports: String(totalReports),
                        authReports: String(authReports),
                        headline: teluguHeadline
                    },
                    android: {
                        notification: {
                            channelId: "admin_alerts",
                            priority: "high"
                        }
                    }
                };

                await admin.messaging().send(adminPushMessage);
                console.log(`[ADMIN_ALERT_FCM] FCM push dispatched to admin_alerts for post ${postId}`);
            } catch (fcmErr: any) {
                console.error("[ADMIN_ALERT_FCM_ERROR] Failed to send FCM admin alert:", fcmErr.message);
            }
        }

        const localizedThanks: Record<string, string> = {
            te: "ధన్యవాదాలు! మీ ఫిర్యాదు అందింది. మా ఎడిటోరియల్ డెస్క్ తక్షణమే పరిశీలిస్తుంది.",
            hi: "धन्यवाद! आपकी रिपोर्ट प्राप्त हो गई है। हमारी संपादकीय टीम शीघ्र इसकी समीक्षा करेगी।",
            mr: "धन्यवाद! तुमची तक्रार प्राप्त झाली आहे. आमची संपादकीय टीम लवकरच तपासणी करेल.",
            ta: "நன்றி! உங்கள் புகார் பெறப்பட்டது. எங்கள் ஆசிரியர் குழு உடனடியாக பரிசீலிக்கும்.",
            kn: "ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ದೂರು ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ನಮ್ಮ ಸಂಪಾದಕೀಯ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಪರಿಶೀಲಿಸುತ್ತದೆ.",
            ml: "നന്ദി! നിങ്ങളുടെ റിപ്പോർട്ട് ലഭിച്ചു. ഞങ്ങളുടെ എഡിറ്റോറിയൽ ടീം ഉടൻ പരിശോധിക്കും.",
            gu: "આભાર! તમારી ફરિયાદ મળી ગઈ છે. અમારી સંપાદકીય ટીમ તરત જ સમીક્ષા કરશે.",
            pa: "ਧੰਨਵਾਦ! ਤੁਹਾਡੀ ਰਿਪੋਰਟ ਮਿਲ ਗਈ ਹੈ। ਸਾਡੀ ਸੰਪਾਦਕੀ ਟੀਮ ਜਲਦੀ ਜਾਂਚ ਕਰੇਗੀ।",
            bn: "ধন্যবাদ! আপনার অভিযোগ গৃহীত হয়েছে। আমাদের সম্পাদকীয় দল দ্রুত পর্যালোচনা করবে।",
            or: "ଧନ୍ୟବାଦ! ଆପଣଙ୍କ ଅଭିଯୋଗ ଗ୍ରହଣ କରାଯାଇଛି। ଆମ ସମ୍ପାଦକୀୟ ଦଳ ଶୀଘ୍ର ସମୀକ୍ଷା କରିବେ।",
            as: "ধন্যবাদ! আপোনাৰ অভিযোগ লাভ কৰা হৈছে। আমাৰ সম্পাদকীয় দলে শীঘ্ৰে পৰীক্ষা কৰিব।",
            ur: "شکریہ! آپ کی رپورٹ موصول ہو گئی ہے۔ ہماری ادارتی ٹیم جلد جائزہ لے گی۔",
            en: "Thank you! Your report has been received and will be reviewed promptly by our editorial desk."
        };

        return {
            success: true,
            message: localizedThanks[postLang] || localizedThanks.en,
            reportCount: totalReports,
            authReportCount: authReports,
            isHidden: isPostHidden
        };
    } catch (error: any) {
        console.error(`[NEWS_REPORT_ERROR] Failed to report post ${postId}:`, error.message);
        throw new HttpsError("internal", error.message || "Failed to submit report.");
    }
});
