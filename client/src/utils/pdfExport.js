import { jsPDF } from 'jspdf';

/**
 * Normalize text to printable WinAnsi/ASCII characters supported by jsPDF's built-in fonts.
 * Prevents mojibake and broken character-width/wrapping calculations on emojis or extended Unicode.
 */
function sanitizeText(value) {
    if (value == null) return '';
    return String(value)
        .replace(/[\u2010-\u2015\u2212]/g, '-')
        .replace(/[\u00A0\u2007\u202F]/g, ' ')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\u2026/g, '...')
        .replace(/\u20B9/g, 'INR ')
        .replace(/\u20AC/g, 'EUR ')
        .replace(/\u00A3/g, 'GBP ')
        .replace(/\u2248/g, '~')
        .replace(/\u2265/g, '>=')
        .replace(/\u2264/g, '<=')
        .replace(/\u2192/g, '->')
        .replace(/[^\x20-\x7E\xB1\u2022\n\r]/g, '')
        .trim();
}

export async function generatePDF(results, ideaDescription) {
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 20;
    const maxBottomY = pageHeight - 22;
    let y = 22;

    const ensureSpace = (needed = 8) => {
        if (y + needed > maxBottomY) {
            pdf.addPage();
            y = 22;
        }
    };

    // Helper functions
    const addTitle = (text, size = 16) => {
        const clean = sanitizeText(text);
        ensureSpace(size * 0.6);
        pdf.setFontSize(size);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(99, 102, 241);
        pdf.text(clean, margin, y);
        y += size * 0.5;
    };

    const addSubtitle = (text) => {
        const clean = sanitizeText(text);
        ensureSpace(10);
        pdf.setFontSize(12);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(50, 50, 50);
        pdf.text(clean, margin, y);
        y += 7;
    };

    const addText = (text, indent = 0) => {
        const clean = sanitizeText(text);
        if (!clean) return;
        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(80, 80, 80);
        const maxWidth = pageWidth - margin * 2 - indent;
        const lines = pdf.splitTextToSize(clean, maxWidth);
        lines.forEach(line => {
            ensureSpace(6);
            pdf.text(line, margin + indent, y);
            y += 5;
        });
    };

    const addScore = (label, score) => {
        ensureSpace(7);
        pdf.setFontSize(10);
        const color = score >= 7 ? [34, 197, 94] : score >= 4 ? [234, 179, 8] : [239, 68, 68];
        pdf.setTextColor(...color);
        pdf.setFont('helvetica', 'bold');
        pdf.text(sanitizeText(`${label}: ${score}/10`), margin, y);
        y += 6;
    };

    const addSpacer = (height = 8) => {
        y += height;
        if (y > maxBottomY) {
            pdf.addPage();
            y = 22;
        }
    };

    // Header
    addTitle('Startup Idea Validation Report', 20);
    addSpacer(2);
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(120, 120, 120);
    pdf.text(
        sanitizeText(`Generated on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}`),
        margin,
        y
    );
    y += 10;

    // Idea Description
    addSubtitle('Startup Idea');
    addText(ideaDescription || 'No description provided');
    addSpacer();

    // Final Verdict
    if (results.finalVerdict) {
        const verdict = results.finalVerdict;
        addTitle('Final Verdict', 14);
        addSpacer(2);

        ensureSpace(12);
        const recText = sanitizeText(verdict.recommendation || 'N/A');
        const recColor = verdict.recommendation === 'GO' ? [34, 197, 94] :
            verdict.recommendation === 'PIVOT' ? [234, 179, 8] : [239, 68, 68];
        pdf.setFontSize(22);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(...recColor);
        pdf.text(recText, margin, y);

        const recWidth = pdf.getTextWidth(recText);
        pdf.setFontSize(14);
        pdf.text(`${verdict.overallScore ?? 0}/10`, margin + recWidth + 8, y);
        y += 10;

        if (verdict.recommendationRationale) {
            addText(verdict.recommendationRationale);
        }
        addSpacer();
    }

    // Success Probability
    if (results.successProbability) {
        const sp = results.successProbability;
        addSubtitle('Success Probability');
        ensureSpace(10);
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'bold');
        const prob = sp.probability ?? sp.successProbability?.percentage ?? 0;
        const probColor = prob >= 70 ? [34, 197, 94] : prob >= 40 ? [234, 179, 8] : [239, 68, 68];
        pdf.setTextColor(...probColor);
        pdf.text(`${prob}%`, margin, y);
        y += 8;

        const ci = sp.confidenceInterval ?? sp.successProbability?.confidenceInterval;
        if (ci) {
            const ciText = typeof ci === 'string' ? ci : `${ci.low}% - ${ci.high}%`;
            addText(`Confidence: ${ciText}`);
        }
        addSpacer();
    }

    // Scores Summary
    addSubtitle('Scores Summary');
    if (results.ideaClarity?.ideaClarityScore != null) addScore('Idea Clarity', results.ideaClarity.ideaClarityScore);
    if (results.marketAnalysis?.marketScore != null) addScore('Market Analysis', results.marketAnalysis.marketScore);
    if (results.competitorAnalysis?.competitorScore != null) addScore('Competitor Analysis', results.competitorAnalysis.competitorScore);
    if (results.businessFeasibility?.feasibilityScore != null) addScore('Business Feasibility', results.businessFeasibility.feasibilityScore);
    addSpacer();

    // Key Findings
    if (results.finalVerdict?.keyStrengths?.length > 0) {
        addSubtitle('Key Strengths');
        results.finalVerdict.keyStrengths.forEach(strength => {
            addText(`- ${strength}`, 5);
        });
        addSpacer();
    }

    if (results.finalVerdict?.criticalWeaknesses?.length > 0) {
        addSubtitle('Critical Weaknesses');
        results.finalVerdict.criticalWeaknesses.forEach(weakness => {
            addText(`- ${weakness}`, 5);
        });
        addSpacer();
    }

    // Risks
    if (results.riskAnalysis?.criticalRisks?.length > 0) {
        addSubtitle('Critical Risks');
        results.riskAnalysis.criticalRisks.forEach(risk => {
            addText(`- ${risk}`, 5);
        });
        addSpacer();
    }

    // Next Steps
    if (results.finalVerdict?.nextSteps?.length > 0) {
        addSubtitle('Recommended Next Steps');
        results.finalVerdict.nextSteps.forEach((step, i) => {
            addText(`${i + 1}. ${step}`, 5);
        });
        addSpacer();
    }

    // Footer on every page
    const totalPages = pdf.getNumberOfPages();
    for (let page = 1; page <= totalPages; page++) {
        pdf.setPage(page);
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(150, 150, 150);
        pdf.text('Powered by AI Startup Validator', margin, pageHeight - 12);
        pdf.text(`Page ${page} of ${totalPages}`, pageWidth - margin - 18, pageHeight - 12);
    }

    // Save
    const fileName = `startup-validation-${new Date().toISOString().split('T')[0]}.pdf`;
    pdf.save(fileName);
    return fileName;
}
