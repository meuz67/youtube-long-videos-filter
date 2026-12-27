namespace YTVideoLanguage {
  export type Code = 'en' | 'uk' | 'other' | 'unknown';

  export interface Evidence {
    title: string;
    description?: string;
    captionLanguages?: string[];
  }

  export interface Result {
    language: Code;
    confidence: number;
  }

  export interface FilterSettings {
    enabled: boolean;
    minSeconds: number;
    videoLanguage: 'en' | 'uk' | 'any';
    showUnknownLanguage: boolean;
  }

  const cache = new Map<string, { signature: string; quality: number; result: Result }>();
  const MIN_CONFIDENCE = 0.72;
  const englishCues = new Set([
    'the', 'and', 'for', 'with', 'this', 'that', 'you', 'are', 'from', 'how', 'what',
    'why', 'when', 'where', 'to', 'of', 'in', 'on', 'is', 'was', 'will', 'can', 'not',
    'about', 'our', 'your', 'official', 'music', 'video', 'episode', 'learn', 'watch',
    'recipe', 'full', 'story', 'today', 'make', 'guide', 'review', 'explained'
  ]);
  const ukrainianCues = new Set([
    'та', 'що', 'це', 'як', 'український', 'українська', 'україна', 'від', 'для', 'але',
    'вони', 'які', 'яка', 'можна', 'буде', 'зараз', 'зробити', 'під', 'про', 'його',
    'їх', 'відео', 'мова', 'сьогодні', 'чому', 'де', 'коли', 'ваш', 'ваша', 'наш', 'наша'
  ]);
  const otherLanguageCues = new Set([
    'hola', 'como', 'para', 'una', 'con', 'por', 'pero', 'está', 'bonjour', 'avec',
    'pour', 'comment', 'mais', 'der', 'die', 'das', 'und', 'nicht', 'ein', 'eine', 'ist',
    'ciao', 'come', 'sono', 'della', 'che', 'uma', 'você', 'não', 'mais', 'que', 'что',
    'это', 'который', 'можно', 'есть', 'или', 'они', 'она', 'привет', 'как', 'чтобы'
  ]);

  function metadataCode(value: string): Code | null {
    const normalized = value.trim().toLowerCase();
    if (/^(en|eng)([-_]|$)/.test(normalized) || normalized === 'english' || normalized === 'англійська') return 'en';
    if (/^(uk|ukr)([-_]|$)/.test(normalized) || normalized === 'ukrainian' || normalized === 'українська') return 'uk';
    if (/^[a-z]{2,3}([-_]|$)/.test(normalized) || /^[a-z]{2,3}$/.test(normalized)) return 'other';
    return null;
  }

  function captionLanguage(captionLanguages: string[] = []): Result | null {
    const languages = new Set(captionLanguages.map(metadataCode).filter((value): value is Code => value !== null));
    if (languages.size !== 1) return null;
    const language = [...languages][0];
    return { language, confidence: 0.96 };
  }

  function wordCueCount(words: string[], cues: Set<string>): number {
    return new Set(words.filter(word => cues.has(word))).size;
  }

  function confident(language: Code, confidence: number): Result {
    return confidence >= MIN_CONFIDENCE
      ? { language, confidence }
      : { language: 'unknown', confidence };
  }

  export function detect(evidence: Evidence): Result {
    const caption = captionLanguage(evidence.captionLanguages);
    if (caption) return caption;

    const text = `${evidence.title} ${evidence.description ?? ''}`.trim().toLowerCase();
    const words = text.match(/\p{L}+/gu) ?? [];
    if (words.length < 3) return { language: 'unknown', confidence: 0.2 };

    const latinWords = words.filter(word => /\p{Script=Latin}/u.test(word));
    const cyrillicWords = words.filter(word => /\p{Script=Cyrillic}/u.test(word));
    const englishCuesFound = wordCueCount(words, englishCues);
    const ukrainianCuesFound = wordCueCount(words, ukrainianCues);
    const otherCuesFound = wordCueCount(words, otherLanguageCues);
    const ukrainianLetters = (text.match(/[іїєґ]/giu) ?? []).length;

    const hasStrongEnglishTitleCue = words.some(word => ['how', 'what', 'why', 'where', 'when'].includes(word));
    const englishScore = englishCuesFound * 1.2 + (latinWords.length >= 8 ? 0.5 : 0) +
      (hasStrongEnglishTitleCue ? 0.8 : 0);
    const ukrainianScore = ukrainianCuesFound * 1.25 + Math.min(ukrainianLetters, 3) * 0.9;
    const englishLikely = latinWords.length >= 3 && englishScore >= 2.9 && (
      englishCuesFound >= 3 || (englishCuesFound >= 2 && words.length >= 5 && hasStrongEnglishTitleCue)
    );
    const ukrainianLikely = cyrillicWords.length >= 2 && (
      (ukrainianLetters >= 1 && ukrainianCuesFound >= 1 && words.length >= 3) ||
      (ukrainianCuesFound >= 3 && words.length >= 5)
    ) && ukrainianScore >= 2.8;

    if (englishLikely && ukrainianLikely) {
      const ratio = Math.max(englishScore, ukrainianScore) / Math.min(englishScore, ukrainianScore);
      if (ratio < 1.65) return { language: 'unknown', confidence: 0.48 };
    }
    if (ukrainianLikely && (!englishLikely || ukrainianScore > englishScore * 1.65)) {
      return confident('uk', Math.min(0.95, 0.67 + ukrainianScore * 0.055));
    }
    if (englishLikely && (!ukrainianLikely || englishScore > ukrainianScore * 1.65)) {
      return confident('en', Math.min(0.94, 0.66 + englishScore * 0.055));
    }

    if (otherCuesFound >= 3 && words.length >= 6) {
      return confident('other', Math.min(0.9, 0.68 + otherCuesFound * 0.045));
    }
    if (cyrillicWords.length >= 5 && cyrillicWords.length > latinWords.length * 2 && ukrainianLetters === 0) {
      return confident('other', 0.78);
    }
    return { language: 'unknown', confidence: 0.35 };
  }

  export function detectForVideo(videoId: string, evidence: Evidence): Result {
    if (!videoId) return detect(evidence);
    const signature = JSON.stringify(evidence);
    const quality = evidence.title.length + (evidence.description?.length ?? 0) +
      (evidence.captionLanguages?.length ?? 0) * 10000;
    const cached = cache.get(videoId);
    if (cached && (cached.signature === signature || cached.quality >= quality)) return cached.result;

    const result = detect(evidence);
    cache.set(videoId, { signature, quality, result });
    if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
    return result;
  }

  export function shouldHide(
    duration: number | null,
    language: Code,
    settings: FilterSettings
  ): boolean {
    const tooShort = settings.enabled && (duration === null || duration < settings.minSeconds);
    const wrongLanguage = settings.videoLanguage !== 'any' && (
      language === 'other' ||
      (language === 'unknown' ? !settings.showUnknownLanguage : language !== settings.videoLanguage)
    );
    return tooShort || wrongLanguage;
  }
}
