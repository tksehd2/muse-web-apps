export const DEFAULT_NAME = 'ぼうけんしゃ';
export const APPEARANCES = ['male', 'female'];
export const heroActor = state => state.appearance === 'female' ? 'hero-female' : 'hero';

export function cleanHeroName(value) {
  if (typeof value !== 'string') return '';
  const name = value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  return Array.from(name).slice(0, 12).join('');
}
