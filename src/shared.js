import { t } from './i18n.js';
export const PHONE = '7601 915355';
export const TEL = 'tel:+917601915355';
export const CATEGORIES = [['Cows', '🐄', 'Cow'], ['Bulls', '🐂', 'Bull'], ['Goats', '🐐', 'Goat'], ['Sheep', '🐑', 'Sheep'], ['Poultry', '🐓', 'Poultry']];
export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const animalName = (l) => [l.breed, t(CATEGORIES.find((c) => c[0] === l.category)?.[2] || '')].filter(Boolean).join(' ');
