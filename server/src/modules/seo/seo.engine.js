/**
 * Deterministic SEO & Anti-Cannibalization Engine for Marketplace Listings.
 * Calibrated against 27 existing live listings (351 pairs): 2 exact clones, max non-clone 0.1519.
 * Pure module with zero database I/O so it can run in unit tests and API controllers identically.
 */

export const SEO_SIMILARITY_WARN = 0.1;
export const SEO_SIMILARITY_BLOCK = 0.2;
export const SEO_MIN_WORDS = 100;
export const SEO_RECOMMENDED_WORDS = 180;
export const SEO_MAX_SLUG_LENGTH = 60;
export const SEO_TITLE_MIN = 30;
export const SEO_TITLE_MAX = 60;
export const SEO_META_MIN = 120;
export const SEO_META_MAX = 160;
export const SEO_MIN_MEDIA = 3;
export const SEO_MAX_KEYWORD_DENSITY = 0.04;

const AVAILABILITY_SCHEMA_MAP = {
  available: "https://schema.org/InStock",
  temporarily_unavailable: "https://schema.org/LimitedAvailability",
  sold_out: "https://schema.org/SoldOut",
};

/**
 * Normalizes prose/markdown into lowercase alphanumeric word tokens.
 * @param {string} text
 * @returns {string[]}
 */
export function normalizeWords(text) {
  if (!text || typeof text !== "string") return [];
  const cleaned = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned.split(/\s+/).filter(Boolean);
}

/**
 * Extracts unique 5-word shingles from text for plagiarism/cannibalization detection.
 * @param {string} text
 * @returns {Set<string>}
 */
export function extractFiveWordShingles(text) {
  const words = normalizeWords(text);
  const shingles = new Set();
  if (words.length < 5) {
    return shingles;
  }
  for (let i = 0; i <= words.length - 5; i += 1) {
    shingles.add(words.slice(i, i + 5).join(" "));
  }
  return shingles;
}

/**
 * Computes Jaccard similarity coefficient between two shingle sets (rounded to 4 decimals).
 * @param {Set<string>} setA
 * @param {Set<string>} setB
 * @returns {number}
 */
export function computeJaccardSimilarity(setA, setB) {
  if (!setA || !setB || setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  const [smaller, larger] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const item of smaller) {
    if (larger.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  if (union === 0) return 0;
  return Number((intersection / union).toFixed(4));
}

/**
 * Truncates text into a clean lowercase URL slug at a word boundary, max 60 characters.
 * @param {string} rawText
 * @param {number} [maxLen=60]
 * @returns {string}
 */
export function buildWordBoundarySlug(rawText, maxLen = SEO_MAX_SLUG_LENGTH) {
  const clean = String(rawText || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!clean) return "";
  if (clean.length <= maxLen) return clean;

  const sliced = clean.slice(0, maxLen);
  const lastHyphen = sliced.lastIndexOf("-");
  const cut = lastHyphen >= 15 ? sliced.slice(0, lastHyphen) : sliced;
  return cut.replace(/-+$/g, "");
}

/**
 * Builds an SEO slug for a listing <= 60 chars at word boundaries.
 * @param {object} params
 * @returns {string}
 */
export function generateSeoListingSlug({ slug, title, area, city, categoryName } = {}) {
  const base =
    String(slug || "").trim() ||
    [title || categoryName || "workspace", area, city].filter(Boolean).join("-");
  return buildWordBoundarySlug(base, SEO_MAX_SLUG_LENGTH);
}

/**
 * Calculates how frequently a target keyword phrase appears relative to total words.
 * @param {string[]} words
 * @param {string} keyword
 * @returns {number}
 */
function computePhraseDensity(words, keyword) {
  const kwTokens = normalizeWords(keyword);
  if (!words.length || !kwTokens.length || kwTokens.length > words.length) return 0;

  let matches = 0;
  for (let i = 0; i <= words.length - kwTokens.length; i += 1) {
    let matched = true;
    for (let j = 0; j < kwTokens.length; j += 1) {
      if (words[i + j] !== kwTokens[j]) {
        matched = false;
        break;
      }
    }
    if (matched) matches += 1;
  }

  return (matches * kwTokens.length) / words.length;
}

/**
 * Checks whether `haystack` contains at least one meaningful word (>= 3 chars) from `phrase`.
 */
function containsMeaningfulToken(haystackLower, phrase) {
  const tokens = normalizeWords(phrase).filter((t) => t.length >= 3 && t !== "and" && t !== "for");
  if (tokens.length === 0) return true;
  if (haystackLower.includes(String(phrase || "").toLowerCase().trim())) return true;
  return tokens.some((tok) => haystackLower.includes(tok));
}

/**
 * Runs deterministic SEO checklist + Jaccard anti-cannibalization checks against sibling listings.
 *
 * @param {object} listingInput Normalized listing candidate
 * @param {Array<object>} [siblings=[]] Sibling/existing listings (excluding current listing)
 * @returns {{
 *   passed: boolean,
 *   score: number,
 *   wordCount: number,
 *   slugLength: number,
 *   maxSimilarity: number,
 *   similarListing: object | null,
 *   blockers: Array<{code: string, field: string, message: string}>,
 *   warnings: Array<{code: string, field: string, message: string}>,
 *   thresholds: object
 * }}
 */
export function validateListingSeo(listingInput = {}, siblings = []) {
  const blockers = [];
  const warnings = [];

  const title = String(listingInput.title || "").trim();
  const seo = listingInput.seo && typeof listingInput.seo === "object" ? listingInput.seo : {};
  const seoTitle = String(seo.title || "").trim();
  const seoMeta = String(seo.meta || "").trim();
  const seoH1 = String(seo.h1 || "").trim();
  const keywords = Array.isArray(seo.keywords)
    ? seo.keywords.map((k) => String(k || "").trim()).filter(Boolean)
    : [];
  const internalLinks = Array.isArray(seo.internalLinks)
    ? seo.internalLinks.map((l) => String(l || "").trim()).filter(Boolean)
    : [];

  const rawMedia = Array.isArray(listingInput.media) ? listingInput.media : [];
  const mediaCount =
    rawMedia.length > 0 ? rawMedia.length : Number(listingInput.mediaCount || 0);

  const explicitAltTexts = Array.isArray(seo.altTexts)
    ? seo.altTexts.map((a) => String(a || "").trim())
    : [];
  const mediaItemAlts = rawMedia.map((m) => String(m?.altText || "").trim());
  const effectiveAltCount = Math.max(
    explicitAltTexts.filter((a) => a.length >= 3).length,
    mediaItemAlts.filter((a) => a.length >= 3).length
  );

  const description = String(listingInput.description || "").trim();
  const descWords = normalizeWords(description);
  const wordCount = descWords.length;

  const loc = listingInput.location && typeof listingInput.location === "object" ? listingInput.location : {};
  const city = String(loc.city || "").trim();
  const area = String(loc.area || "").trim();
  const address = String(loc.address || "").trim();

  const categoryName = String(
    listingInput.categoryName ||
      listingInput.categoryId?.name ||
      listingInput.category ||
      ""
  ).trim();

  const slug = String(listingInput.slug || "").trim();
  const basePrice = Number(listingInput?.pricing?.basePrice);

  // 1. SEO Title checks (unique, 30-60 chars, contains category + locality)
  if (!seoTitle || seoTitle.length < SEO_TITLE_MIN || seoTitle.length > SEO_TITLE_MAX) {
    blockers.push({
      code: "SEO_TITLE_LENGTH",
      field: "seo.title",
      message: `SEO title must be ${SEO_TITLE_MIN}–${SEO_TITLE_MAX} characters (currently ${seoTitle.length}).`,
    });
  } else {
    const lowerSeoTitle = seoTitle.toLowerCase();
    const hasLocality =
      (area && containsMeaningfulToken(lowerSeoTitle, area)) ||
      (city && containsMeaningfulToken(lowerSeoTitle, city));
    const hasCategory = categoryName ? containsMeaningfulToken(lowerSeoTitle, categoryName) : true;

    if (!hasLocality || !hasCategory) {
      blockers.push({
        code: "SEO_TITLE_CONTEXT",
        field: "seo.title",
        message:
          "SEO title must reference both the workspace category and the locality/city for search relevance.",
      });
    }
  }

  // Unique title & meta against siblings
  const selfId = listingInput._id ? String(listingInput._id) : null;
  const filteredSiblings = Array.isArray(siblings)
    ? siblings.filter((s) => !selfId || String(s._id) !== selfId)
    : [];

  if (seoTitle) {
    const dupTitle = filteredSiblings.find((s) => {
      const siblingSeoTitle = String(s?.seo?.title || "").trim().toLowerCase();
      const siblingBaseTitle = String(s?.title || "").trim().toLowerCase();
      const target = seoTitle.toLowerCase();
      return siblingSeoTitle === target || siblingBaseTitle === target;
    });
    if (dupTitle) {
      blockers.push({
        code: "SEO_TITLE_DUPLICATE",
        field: "seo.title",
        message: `SEO title duplicates an existing listing ("${dupTitle.title || dupTitle.slug}").`,
      });
    }
  }

  // 2. Meta description checks (unique, 120-160 chars)
  if (!seoMeta || seoMeta.length < SEO_META_MIN || seoMeta.length > SEO_META_MAX) {
    blockers.push({
      code: "SEO_META_LENGTH",
      field: "seo.meta",
      message: `Meta description must be ${SEO_META_MIN}–${SEO_META_MAX} characters (currently ${seoMeta.length}).`,
    });
  }

  if (seoMeta) {
    const dupMeta = filteredSiblings.find(
      (s) => String(s?.seo?.meta || "").trim().toLowerCase() === seoMeta.toLowerCase()
    );
    if (dupMeta) {
      blockers.push({
        code: "SEO_META_DUPLICATE",
        field: "seo.meta",
        message: `Meta description duplicates "${dupMeta.title || dupMeta.slug}".`,
      });
    }
  }

  // 3. Body description word count
  if (wordCount < SEO_MIN_WORDS) {
    blockers.push({
      code: "DESCRIPTION_TOO_SHORT",
      field: "description",
      message: `Listing description needs at least ${SEO_MIN_WORDS} words (currently ${wordCount} words).`,
    });
  } else if (wordCount < SEO_RECOMMENDED_WORDS) {
    warnings.push({
      code: "DESCRIPTION_THIN_WARNING",
      field: "description",
      message: `Description is ${wordCount} words. ${SEO_RECOMMENDED_WORDS}+ words are recommended for competitive local search.`,
    });
  }

  // 4. Controlled location completeness
  if (!city || !area || !address) {
    blockers.push({
      code: "LOCATION_INCOMPLETE",
      field: "location",
      message: "City, micro-market/area, and full street address are all required.",
    });
  }

  // 5. Media & Alt texts
  if (mediaCount < SEO_MIN_MEDIA) {
    blockers.push({
      code: "MEDIA_MINIMUM",
      field: "media",
      message: `Upload at least ${SEO_MIN_MEDIA} real workspace images (currently ${mediaCount}).`,
    });
  }

  const requiredAlts = Math.max(SEO_MIN_MEDIA, mediaCount);
  if (effectiveAltCount < requiredAlts) {
    blockers.push({
      code: "ALT_TEXT_MISSING",
      field: "seo.altTexts",
      message: `Provide descriptive image alt text for all ${requiredAlts} images (${effectiveAltCount}/${requiredAlts} provided).`,
    });
  }

  // 6. Numeric positive pricing
  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    blockers.push({
      code: "PRICE_INVALID",
      field: "pricing.basePrice",
      message: "A numeric base price greater than zero is required.",
    });
  }

  // 7. Word-boundary slug <= 60 chars and unique
  const slugFormatValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  if (!slug || !slugFormatValid || slug.length > SEO_MAX_SLUG_LENGTH) {
    blockers.push({
      code: "SLUG_INVALID",
      field: "slug",
      message: `Canonical slug must be lowercase alphanumeric/hyphens and at most ${SEO_MAX_SLUG_LENGTH} characters (currently ${slug.length}).`,
    });
  } else {
    const dupSlug = filteredSiblings.find(
      (s) => String(s?.slug || "").trim().toLowerCase() === slug.toLowerCase()
    );
    if (dupSlug) {
      blockers.push({
        code: "SLUG_DUPLICATE",
        field: "slug",
        message: `Canonical slug "/${slug}" is already used by another listing.`,
      });
    }
  }

  // 8. 5-word shingle Jaccard similarity check
  const selfShingles = extractFiveWordShingles(description);
  let maxSimilarity = 0;
  let bestMatch = null;

  if (selfShingles.size > 0 && filteredSiblings.length > 0) {
    for (const sibling of filteredSiblings) {
      const siblingShingles = extractFiveWordShingles(sibling?.description || "");
      const score = computeJaccardSimilarity(selfShingles, siblingShingles);
      if (score > maxSimilarity) {
        maxSimilarity = score;
        bestMatch = sibling;
      }
    }
  }

  if (maxSimilarity >= SEO_SIMILARITY_BLOCK) {
    blockers.push({
      code: "CONTENT_TOO_SIMILAR",
      field: "description",
      message: `Description has ${(maxSimilarity * 100).toFixed(0)}% 5-word similarity with "${bestMatch?.title || bestMatch?.slug || "existing listing"}" (block threshold >= ${Math.round(SEO_SIMILARITY_BLOCK * 100)}%). Rewrite unique location/amenity copy.`,
    });
  } else if (maxSimilarity >= SEO_SIMILARITY_WARN) {
    warnings.push({
      code: "CONTENT_SIMILARITY_WARNING",
      field: "description",
      message: `Description shares ${(maxSimilarity * 100).toFixed(0)}% 5-word phrasing with "${bestMatch?.title || bestMatch?.slug || "another listing"}". Consider adding property-specific highlights.`,
    });
  }

  // 9. Warnings: H1, Keyword density, Internal links
  if (!seoH1) {
    warnings.push({
      code: "H1_MISSING",
      field: "seo.h1",
      message: "Custom SEO H1 headline is blank; page will fall back to listing title.",
    });
  } else {
    const lowerH1 = seoH1.toLowerCase();
    const h1HasLoc =
      (area && containsMeaningfulToken(lowerH1, area)) ||
      (city && containsMeaningfulToken(lowerH1, city)) ||
      (title && containsMeaningfulToken(lowerH1, title));
    if (!h1HasLoc) {
      warnings.push({
        code: "H1_LOCALITY_MISMATCH",
        field: "seo.h1",
        message: "H1 headline should align with the workspace title and city/area.",
      });
    }
  }

  if (keywords.length > 0 && wordCount > 0) {
    let highestDensity = 0;
    let stuffedKeyword = "";
    for (const kw of keywords) {
      const density = computePhraseDensity(descWords, kw);
      if (density > highestDensity) {
        highestDensity = density;
        stuffedKeyword = kw;
      }
    }
    if (highestDensity > SEO_MAX_KEYWORD_DENSITY) {
      warnings.push({
        code: "KEYWORD_STUFFING",
        field: "seo.keywords",
        message: `Keyword "${stuffedKeyword}" density is ${(highestDensity * 100).toFixed(1)}% (> 4% threshold). Keep prose natural.`,
      });
    }
  }

  if (internalLinks.length === 0) {
    warnings.push({
      code: "INTERNAL_LINKS_MISSING",
      field: "seo.internalLinks",
      message: "No internal links referenced; add nearby micro-market or category links for crawl depth.",
    });
  }

  const rawScore = 100 - blockers.length * 12 - warnings.length * 4;
  const score = Math.max(0, Math.min(100, rawScore));

  return {
    passed: blockers.length === 0,
    score,
    wordCount,
    slugLength: slug.length,
    maxSimilarity,
    similarListing: bestMatch
      ? {
          _id: bestMatch._id ? String(bestMatch._id) : null,
          title: bestMatch.title || "",
          slug: bestMatch.slug || "",
          similarity: maxSimilarity,
        }
      : null,
    blockers,
    warnings,
    thresholds: {
      warn: SEO_SIMILARITY_WARN,
      block: SEO_SIMILARITY_BLOCK,
      minWords: SEO_MIN_WORDS,
      recommendedWords: SEO_RECOMMENDED_WORDS,
      maxSlugLength: SEO_MAX_SLUG_LENGTH,
    },
  };
}

/**
 * Generates clean LocalBusiness + Offer JSON-LD markup for a listing page.
 * Strictly omits fake aggregateRating or review entries.
 *
 * @param {object} params
 * @returns {object}
 */
export function buildListingStructuredData({ listing, contact, canonicalUrl }) {
  const loc = listing?.location || {};
  const mediaUrls = (listing?.media || [])
    .map((m) => m?.mediaId?.secureUrl || m?.secureUrl || m?.url || "")
    .filter(Boolean);

  const schema = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: listing?.seo?.h1 || listing?.title || "Managed Workspace",
    description:
      listing?.seo?.meta ||
      String(listing?.description || "").replace(/\s+/g, " ").trim().slice(0, 160),
    url: canonicalUrl,
    ...(mediaUrls.length > 0 ? { image: mediaUrls } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: loc.address || "",
      addressLocality: loc.area || loc.city || "",
      addressRegion: loc.city || "",
      addressCountry: "IN",
    },
    ...(contact?.phone ? { telephone: contact.phone } : {}),
    ...(contact?.email ? { email: contact.email } : {}),
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: listing?.pricing?.currency || "INR",
      price: String(listing?.pricing?.basePrice || 0),
      availability:
        AVAILABILITY_SCHEMA_MAP[listing?.availability || "available"] ||
        "https://schema.org/InStock",
    },
  };

  return schema;
}

export default {
  SEO_SIMILARITY_WARN,
  SEO_SIMILARITY_BLOCK,
  SEO_MIN_WORDS,
  SEO_RECOMMENDED_WORDS,
  SEO_MAX_SLUG_LENGTH,
  normalizeWords,
  extractFiveWordShingles,
  computeJaccardSimilarity,
  buildWordBoundarySlug,
  generateSeoListingSlug,
  validateListingSeo,
  buildListingStructuredData,
};
