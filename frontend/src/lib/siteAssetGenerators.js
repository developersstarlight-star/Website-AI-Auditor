/**
 * Site Asset Generators: sitemap.xml, llms.txt, llms-full.txt
 * Follows sitemaps.org 0.9 and llmstxt.org specifications.
 */

export function getAuditOrigin(audit) {
  if (audit?.origin) return audit.origin.replace(/\/$/, '');
  if (audit?.url) {
    try {
      return new URL(audit.url).origin;
    } catch (_) {
      // fall through
    }
  }
  return 'https://example.com';
}

function deriveSiteName(audit, origin, rootPage) {
  if (rootPage?.title) {
    // Strip common title suffixes like "Home | Brand" or "Brand - Tagline"
    const cleaned = rootPage.title.split(/\s*[|\-–—:]\s*/)[0]?.trim();
    if (cleaned && cleaned.length >= 2 && cleaned.length <= 60) {
      return cleaned;
    }
    return rootPage.title.trim();
  }
  const hostname = audit?.hostname || origin.replace(/^https?:\/\//, '').replace(/^www\./, '');
  const base = hostname.split('.')[0] || hostname;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function derivePathLabel(url, origin) {
  try {
    const pathname = new URL(url).pathname;
    if (!pathname || pathname === '/') return 'Home';
    const lastSeg = pathname.split('/').filter(Boolean).pop() || 'Page';
    return lastSeg
      .replace(/[-_]+/g, ' ')
      .replace(/\.\w+$/, '')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } catch (_) {
    return url === origin ? 'Home' : 'Page';
  }
}

export function getNormalizedAuditPages(audit) {
  const origin = getAuditOrigin(audit);

  if (audit?.pagesData && audit.pagesData.length > 0) {
    const seen = new Set();
    const validPages = [];

    for (const p of audit.pagesData) {
      if (!p?.url) continue;
      const trimmedUrl = p.url.trim();
      if (seen.has(trimmedUrl)) continue;
      if (p.isBroken || (typeof p.statusCode === 'number' && p.statusCode >= 400)) continue;
      seen.add(trimmedUrl);
      validPages.push({
        ...p,
        url: trimmedUrl,
        title: (p.title || '').trim() || derivePathLabel(trimmedUrl, origin),
      });
    }

    if (validPages.length > 0) {
      validPages.sort((a, b) => {
        try {
          const pa = new URL(a.url).pathname.split('/').filter(Boolean).length;
          const pb = new URL(b.url).pathname.split('/').filter(Boolean).length;
          return pa - pb;
        } catch (_) {
          return 0;
        }
      });
      return validPages;
    }
  }

  return [
    { url: origin, title: 'Home', metaDescription: 'Main landing page and overview.', wordCount: 0 },
    { url: `${origin}/about`, title: 'About', metaDescription: 'Company background, mission, and team.', wordCount: 0 },
    { url: `${origin}/services`, title: 'Services', metaDescription: 'Core services and capabilities.', wordCount: 0 },
    { url: `${origin}/pricing`, title: 'Pricing', metaDescription: 'Plans, packages, and pricing details.', wordCount: 0 },
    { url: `${origin}/blog`, title: 'Blog', metaDescription: 'Articles, guides, and product updates.', wordCount: 0 },
    { url: `${origin}/contact`, title: 'Contact', metaDescription: 'Contact information and support channels.', wordCount: 0 },
  ];
}

export function generateSitemapXml(audit) {
  const origin = getAuditOrigin(audit);
  const pages = getNormalizedAuditPages(audit);
  const today = new Date().toISOString().split('T')[0];

  const entries = pages.map((page) => {
    let priority = '0.6';
    let freq = 'weekly';
    try {
      const segs = new URL(page.url).pathname.split('/').filter(Boolean);
      if (segs.length === 0) {
        priority = '1.0';
        freq = 'daily';
      } else if (segs.length === 1) {
        priority = '0.8';
        freq = 'weekly';
      } else if (segs.length === 2) {
        priority = '0.6';
        freq = 'weekly';
      } else {
        priority = '0.4';
        freq = 'monthly';
      }
    } catch (_) {
      // keep defaults
    }

    return `  <url>\n    <loc>${page.url}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9\n        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">\n${entries.join('\n')}\n</urlset>`;
}

function classifyPageSection(page, origin) {
  let pathname = '/';
  try {
    pathname = new URL(page.url).pathname.toLowerCase();
  } catch (_) {
    return 'Core Pages';
  }

  if (pathname === '/' || pathname === '') return 'Core Pages';

  if (/\/(privacy|terms|cookie|legal|gdpr|compliance|disclaimer|login|signin|signup|register|auth|account|cart|checkout)\b/.test(pathname)) {
    return 'Optional';
  }

  if (/\/(docs|documentation|guide|guides|help|faq|faqs|kb|knowledge-base|wiki|api|reference|tutorial|tutorials|support)\b/.test(pathname)) {
    return 'Documentation & Guides';
  }

  if (/\/(blog|articles|news|resources|case-studies|insights|stories|changelog|updates)\b/.test(pathname)) {
    return 'Blog & Resources';
  }

  if (/\/(product|products|service|services|solution|solutions|feature|features|platform|pricing|plans|integrations|tools)\b/.test(pathname)) {
    return 'Products & Solutions';
  }

  if (/\/(about|company|team|careers|contact|partners|press)\b/.test(pathname)) {
    return 'Core Pages';
  }

  return 'Additional Pages';
}

function buildConcisePageDescription(page, origin) {
  if (page.metaDescription && page.metaDescription.trim()) {
    return page.metaDescription.replace(/\s+/g, ' ').trim();
  }

  if (page.contentExcerpt && page.contentExcerpt.trim()) {
    const clean = page.contentExcerpt.replace(/\s+/g, ' ').trim();
    const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] || clean;
    return firstSentence.length > 160 ? `${firstSentence.slice(0, 157).trim()}...` : firstSentence;
  }

  if (page.headings && page.headings.length > 0) {
    const topHeadings = page.headings
      .map((h) => h.text)
      .filter(Boolean)
      .slice(0, 3);
    if (topHeadings.length > 0) {
      return `Covers ${topHeadings.join(', ')}.`;
    }
  }

  const label = derivePathLabel(page.url, origin);
  if (page.wordCount && page.wordCount > 0) {
    return `${label} page (${page.wordCount.toLocaleString()} words).`;
  }
  return `${label} page on ${origin.replace(/^https?:\/\//, '')}.`;
}

export function generateLlmsTxt(audit) {
  const origin = getAuditOrigin(audit);
  const pages = getNormalizedAuditPages(audit);
  const rootPage = pages.find((p) => {
    try {
      const u = new URL(p.url);
      return u.pathname === '/' || u.pathname === '';
    } catch (_) {
      return p.url === origin;
    }
  }) || pages[0];

  const siteName = deriveSiteName(audit, origin, rootPage);
  const rawOverview =
    rootPage?.metaDescription?.trim() ||
    (audit?.aiOverview ? audit.aiOverview.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').trim() : '') ||
    `Official web presence and documentation index for ${siteName} (${origin}).`;

  const sectionOrder = [
    'Core Pages',
    'Products & Solutions',
    'Documentation & Guides',
    'Blog & Resources',
    'Additional Pages',
    'Optional',
  ];

  const grouped = new Map();
  for (const sec of sectionOrder) grouped.set(sec, []);

  for (const page of pages) {
    const sec = classifyPageSection(page, origin);
    if (!grouped.has(sec)) grouped.set(sec, []);
    grouped.get(sec).push(page);
  }

  const lines = [
    `# ${siteName}`,
    '',
    `> ${rawOverview.replace(/\n+/g, ' ').trim()}`,
    '',
    `- **Canonical URL**: ${origin}`,
    `- **XML Sitemap**: ${origin}/sitemap.xml`,
    `- **Full Context File**: ${origin}/llms-full.txt`,
    `- **Indexed Pages**: ${pages.length}`,
    '',
  ];

  for (const sec of sectionOrder) {
    const list = grouped.get(sec);
    if (!list || list.length === 0) continue;

    lines.push(`## ${sec}`, '');
    for (const page of list) {
      const desc = buildConcisePageDescription(page, origin);
      lines.push(`- [${page.title}](${page.url}): ${desc}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function generateLlmsFullTxt(audit) {
  const origin = getAuditOrigin(audit);
  const pages = getNormalizedAuditPages(audit);
  const today = new Date().toISOString().split('T')[0];
  const rootPage = pages.find((p) => {
    try {
      const u = new URL(p.url);
      return u.pathname === '/' || u.pathname === '';
    } catch (_) {
      return p.url === origin;
    }
  }) || pages[0];

  const siteName = deriveSiteName(audit, origin, rootPage);
  const rawOverview =
    rootPage?.metaDescription?.trim() ||
    (audit?.aiOverview ? audit.aiOverview.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').trim() : '') ||
    `Complete machine-readable site context for ${siteName} (${origin}).`;

  const lines = [
    `# ${siteName} — Full Context (llms-full.txt)`,
    '',
    `> ${rawOverview.replace(/\n+/g, ' ').trim()}`,
    '',
    `- **Source Origin**: ${origin}`,
    `- **Generated**: ${today}`,
    `- **Total Pages**: ${pages.length}`,
    `- **Concise Index**: ${origin}/llms.txt`,
    `- **XML Sitemap**: ${origin}/sitemap.xml`,
    '',
    '## Table of Contents',
    '',
  ];

  pages.forEach((page, idx) => {
    lines.push(`${idx + 1}. [${page.title}](${page.url})`);
  });

  lines.push('');

  pages.forEach((page) => {
    const desc = buildConcisePageDescription(page, origin);
    lines.push('---', '');
    lines.push(`## ${page.title}`, '');
    lines.push(`- **URL**: ${page.url}`);
    if (typeof page.wordCount === 'number' && page.wordCount > 0) {
      lines.push(`- **Word Count**: ${page.wordCount.toLocaleString()}`);
    }
    if (page.schemaTypes && page.schemaTypes.length > 0) {
      lines.push(`- **Schema.org Types**: ${page.schemaTypes.join(', ')}`);
    }
    lines.push('');
    lines.push(`> ${desc}`, '');

    if (page.headings && page.headings.length > 0) {
      lines.push('### Page Outline', '');
      for (const h of page.headings) {
        if (!h?.text) continue;
        const indent = h.tag === 'h1' ? '' : h.tag === 'h2' ? '  ' : '    ';
        lines.push(`${indent}- ${h.text}`);
      }
      lines.push('');
    }

    lines.push('### Content', '');
    if (page.contentExcerpt && page.contentExcerpt.trim()) {
      lines.push(page.contentExcerpt.trim(), '');
    } else {
      lines.push(
        `Summary: ${desc} (Re-run a fresh audit to populate full extracted body text for this page.)`,
        ''
      );
    }
  });

  return lines.join('\n').trim() + '\n';
}

export function getLlmsStats(audit) {
  const pages = getNormalizedAuditPages(audit);
  const llmsTxt = generateLlmsTxt(audit);
  const llmsFullTxt = generateLlmsFullTxt(audit);
  const totalWords = pages.reduce((acc, p) => acc + (p.wordCount || 0), 0);
  const estimatedTokens = Math.max(1, Math.round(llmsFullTxt.length / 4));
  const hasRichContent = pages.some((p) => Boolean(p.contentExcerpt && p.contentExcerpt.trim()));

  return {
    pageCount: pages.length,
    totalWords,
    estimatedTokens,
    llmsTxtBytes: llmsTxt.length,
    llmsFullTxtBytes: llmsFullTxt.length,
    hasRichContent,
  };
}
