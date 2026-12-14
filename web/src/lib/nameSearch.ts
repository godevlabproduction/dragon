/**
 * Name search that treats Cyrillic and Latin spelling as the same, because
 * clients sign up with either: "Mic", "Миц" and "Micevski" all match.
 * Kept in step with mobile/src/utils/nameSearch.ts.
 */

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ѓ: 'g', е: 'e', ж: 'z', з: 'z',
  ѕ: 'dz', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'l', м: 'm', н: 'n', њ: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', ќ: 'k', у: 'u', ф: 'f', х: 'h',
  ц: 'c', ч: 'c', џ: 'dz', ш: 's',
};

const normalizeName = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[а-џѐѝ]/g, (ch) => CYRILLIC[ch] ?? ch)
    // č, š, ž, ć and the like → their plain letter
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    // Latin letter pairs that stand for one Macedonian letter
    .replace(/([csz])h/g, '$1')
    .replace(/([gknl])j/g, '$1')
    .replace(/\s+/g, ' ');

/** True when any of the values contains the query, in either alphabet. */
export const matchesName = (query: string, ...values: (string | null | undefined)[]): boolean => {
  const needle = normalizeName(query);
  return values.some((value) => !!value && normalizeName(value).includes(needle));
};
