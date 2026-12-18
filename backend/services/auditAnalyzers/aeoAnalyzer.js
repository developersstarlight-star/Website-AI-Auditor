/**
 * Answer Engine Optimization (AEO) Analyzer (5.6)
 * Analyzes whether content is structured to answer user queries directly and effectively
 * for voice assistants, featured snippets, and AI search answer boxes.
 */

function analyzeAeo(crawlResult) {
  const issues = [];
  let aeoScore = 100;

  const { pages, rootUrl } = crawlResult;
  const rootPage = pages.find((p) => p.url === rootUrl) || pages[0];

  if (!rootPage) {
    return { score: 50, issues: [] };
  }

  // Aggregate AEO metrics across pages
  let hasFaqSchema = false;
  let hasHowToSchema = false;
  let totalQuestionHeadings = 0;
  let pagesWithDirectAnswerFormat = 0;
  let pagesWithAuthorInfo = 0;
  let pagesWithFaqOpportunity = 0;

  // Interrogative patterns
  const questionRegex = /^(what|how|why|when|where|who|which|can|does|do|is|are|should|will)\b/i;

  pages.forEach((page) => {
    if (page.isBroken) return;

    // Check schema for AEO-friendly types
    const schemas = page.schemaTypes || [];
    if (schemas.some((s) => /FAQPage|QAPage/i.test(s))) hasFaqSchema = true;
    if (schemas.some((s) => /HowTo/i.test(s))) hasHowToSchema = true;
    if (schemas.some((s) => /Person|Author/i.test(s))) pagesWithAuthorInfo++;

    // Count question-based headings
    const questionHeadings = (page.headings || []).filter((h) => {
      const text = h.text.trim();
      return text.endsWith('?') || questionRegex.test(text);
    });

    totalQuestionHeadings += questionHeadings.length;

    // Check if page covers features/services/products but lacks FAQs
    const isCommercialPage = /product|service|pricing|feature|solution|about|home/i.test(page.url);
    if (isCommercialPage && questionHeadings.length === 0 && !schemas.includes('FAQPage')) {
      pagesWithFaqOpportunity++;
    }

    // Direct answer test on body text
    const textSnippet = page.cleanBodyText || '';
    if (questionHeadings.length > 0 && textSnippet.length > 300) {
      pagesWithDirectAnswerFormat++;
    }
  });

  // 1. Issue: Missing FAQ Schema (FAQPage / QAPage)
  if (!hasFaqSchema) {
    aeoScore -= 20;
    issues.push({
      title: 'Missing FAQPage Structured Data (FAQ Schema)',
      description: 'Search engines and conversational AI engines rely heavily on FAQPage schema to surface quick answers and expand search result snippets.',
      affectedUrl: rootPage.url,
      category: 'AEO',
      severity: 'High',
      impact: 'High',
      confidence: 'High',
      evidence: 'No JSON-LD schema of type "FAQPage" found across crawled pages.',
      recommendedSolution: 'Add a structured FAQ section with FAQPage Schema markup in JSON-LD format answering top customer questions.',
      suggestedImplementation: `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "FAQPage",\n  "mainEntity": [{\n    "@type": "Question",\n    "name": "What services does your business offer?",\n    "acceptedAnswer": {\n      "@type": "Answer",\n      "text": "We provide end-to-end automated business solutions and customer management."\n    }\n  }]\n}\n</script>`,
      verificationMethod: 'Validate using Google Rich Results Test to verify FAQ rich snippet qualification.',
      rootCauseGroup: 'Answer Engine Readiness',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 2. Issue: Lack of Question-Based Content (Headings)
  if (totalQuestionHeadings < 2) {
    aeoScore -= 18;
    issues.push({
      title: 'Lack of Question-Based Content for Voice & Answer Engines',
      description: 'Found minimal question-based headings (e.g. "What is...", "How does it work?", "Why choose us?"). Answer engines extract concise answers paired with explicit question triggers.',
      affectedUrl: rootPage.url,
      category: 'AEO',
      severity: 'Medium',
      impact: 'High',
      confidence: 'High',
      evidence: `Identified only ${totalQuestionHeadings} question-formatted headings across ${pages.length} crawled pages.`,
      recommendedSolution: 'Reframe key informational sub-headings into common customer questions (H2/H3), immediately followed by 40-60 word definitive summary answers.',
      suggestedImplementation: `<h2>How does our platform optimize your workflow?</h2>\n<p>Our platform automates repetitive inventory, challans, and customer inquiries in real time, reducing manual effort by up to 80% while ensuring 24/7 responsiveness.</p>`,
      verificationMethod: 'Review headings hierarchy in DOM to ensure key search intent questions are addressed directly.',
      rootCauseGroup: 'Answer Engine Readiness',
      implementationEffort: 'Medium',
      affectedPagesCount: pages.length,
    });
  }

  // 3. Issue: Direct Answer Completeness & Paragraph Structure
  const bodyText = rootPage.cleanBodyText || '';
  const paragraphs = bodyText.split(/(?<=[.?!])\s+/);
  const longParagraphs = paragraphs.filter((p) => p.split(/\s+/).length > 70);

  if (longParagraphs.length > 2) {
    aeoScore -= 12;
    issues.push({
      title: 'Content Paragraphs Too Dense for Direct Answer Extraction',
      description: 'Multiple text blocks contain over 70 words without bullet points or concise answer leads. AI answer bots prioritize structured, 35-55 word direct answer summaries.',
      affectedUrl: rootPage.url,
      category: 'AEO',
      severity: 'Low',
      impact: 'Medium',
      confidence: 'Medium',
      evidence: `Found ${longParagraphs.length} long text paragraphs exceeding 70 words on primary landing page.`,
      recommendedSolution: 'Adopt the "Inverted Pyramid" writing style: start each section with a direct 1-sentence answer, followed by bulleted supporting facts.',
      suggestedImplementation: `<p><strong>Direct Answer:</strong> The primary benefit is instant data synchronization across branches.</p>\n<ul>\n  <li>Zero manual re-entry</li>\n  <li>Real-time inventory tracking</li>\n</ul>`,
      verificationMethod: 'Review readability metrics and ensure answers to core questions are located in the first 2 sentences.',
      rootCauseGroup: 'Content Structure & Semantics',
      implementationEffort: 'Medium',
      affectedPagesCount: 1,
    });
  }

  // 4. Issue: Missing Author / E-E-A-T Credential Indicators
  if (pagesWithAuthorInfo === 0) {
    aeoScore -= 10;
    issues.push({
      title: 'Missing Author & Organizational Byline Information',
      description: 'Pages lack identifiable author credentials or explicit editorial contributor information. Answer engines evaluate content trustworthiness (E-E-A-T) when determining which source to quote.',
      affectedUrl: rootPage.url,
      category: 'AEO',
      severity: 'Low',
      impact: 'Medium',
      confidence: 'High',
      evidence: 'No author metadata, author bio markup, or Organization publisher schema found.',
      recommendedSolution: 'Include an author or publisher attribution snippet with credentials, along with links to an About or Team page.',
      suggestedImplementation: `<div class="author-box">\n  <span>Written by <strong>Industry Expert</strong>, Reviewed by <strong>Editorial Team</strong></span>\n</div>`,
      verificationMethod: 'Verify author or publisher schema in Schema.org validator.',
      rootCauseGroup: 'E-E-A-T & Trust Signals',
      implementationEffort: 'Low',
      affectedPagesCount: pages.length,
    });
  }

  // 5. Issue: High-Value FAQ Opportunities
  if (pagesWithFaqOpportunity > 0) {
    issues.push({
      title: `High-Value FAQ Opportunities Identified (${pagesWithFaqOpportunity} page${pagesWithFaqOpportunity > 1 ? 's' : ''})`,
      description: `Discovered key product or service pages that do not currently provide an FAQ section to capture long-tail conversational searches.`,
      affectedUrl: rootPage.url,
      category: 'AEO',
      severity: 'Medium',
      impact: 'Medium',
      confidence: 'High',
      evidence: `${pagesWithFaqOpportunity} commercial page(s) lack structured FAQ components.`,
      recommendedSolution: 'Add 4-6 targeted Q&A pairs at the bottom of each key page addressing common customer objections and pricing queries.',
      suggestedImplementation: `<section class="faq-section">\n  <h3>Frequently Asked Questions</h3>\n  <!-- Add 4-6 collapsible Q&A pairs with FAQPage schema -->\n</section>`,
      verificationMethod: 'Confirm presence of FAQ section on target landing pages.',
      rootCauseGroup: 'Answer Engine Readiness',
      implementationEffort: 'Medium',
      affectedPagesCount: pagesWithFaqOpportunity,
    });
  }

  aeoScore = Math.max(30, Math.min(100, Math.round(aeoScore)));

  return {
    score: aeoScore,
    stats: {
      hasFaqSchema,
      hasHowToSchema,
      totalQuestionHeadings,
      pagesWithAuthorInfo,
      pagesWithFaqOpportunity,
    },
    issues,
  };
}

module.exports = {
  analyzeAeo,
};

