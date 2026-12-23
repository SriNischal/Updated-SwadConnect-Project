import { useCustomer } from '../store/useCustomerStore';
import type { Lang } from '../types';

/** Small dictionary for the most visible strings. Move to i18next or similar when the copy grows. */
const D = {
  home: { en: 'Home', hi: 'होम', te: 'హోమ్' },
  search: { en: 'Search', hi: 'खोजें', te: 'వెతకండి' },
  orders: { en: 'Orders', hi: 'ऑर्डर', te: 'ఆర్డర్లు' },
  cart: { en: 'Cart', hi: 'कार्ट', te: 'కార్ట్' },
  changeArea: { en: 'Change area', hi: 'इलाका बदलें', te: 'ప్రాంతం మార్చండి' },
  namaste: { en: 'Namaste', hi: 'नमस्ते', te: 'నమస్తే' },
  hero1: { en: 'Ghar ka swad,', hi: 'घर का स्वाद,', te: 'ఇంటి రుచి,' },
  hero2: { en: 'delivered hot.', hi: 'गरमागरम डिलीवर।', te: 'వేడివేడిగా మీ ఇంటికి.' },
  heroSub: {
    en: '{n} kitchens in {city} are cooking right now — biryani, thali, dosa, chaat and more. Track your rider live, pay by UPI, card or cash on delivery.',
    hi: '{city} में {n} किचन अभी खाना बना रहे हैं — बिरयानी, थाली, डोसा, चाट और भी बहुत कुछ। राइडर को लाइव ट्रैक करें, UPI, कार्ड या कैश से भुगतान करें।',
    te: '{city}లో {n} కిచెన్‌లు ఇప్పుడే వండుతున్నాయి — బిర్యానీ, థాలీ, దోశ, చాట్ ఇంకా ఎన్నో. రైడర్‌ని లైవ్‌గా ట్రాక్ చేయండి, UPI, కార్డ్ లేదా క్యాష్‌తో చెల్లించండి.',
  },
  heroMobileSub: {
    en: '{n} kitchens delivering in {city}.',
    hi: '{city} में {n} किचन डिलीवरी कर रहे हैं।',
    te: '{city}లో {n} కిచెన్‌లు డెలివరీ చేస్తున్నాయి.',
  },
  searchPh: { en: "Search dishes or restaurants", hi: "खाना खोजें", te: "ఆహారం వెతకండి" },
  findFood: { en: 'Find food', hi: 'खाना खोजें', te: 'ఆహారం వెతకండి' },
  popularIn: { en: 'Popular in {city}', hi: '{city} में लोकप्रिय', te: '{city}లో పాపులర్' },
  craving: { en: 'What are you craving today?', hi: 'आज क्या खाने का मन है?', te: 'ఈ రోజు ఏం తినాలనిపిస్తోంది?' },
  vegMode: { en: 'Veg mode', hi: 'वेज मोड', te: 'వెజ్ మోడ్' },
  placeOrder: { en: 'Place order', hi: 'ऑर्डर करें', te: 'ఆర్డర్ చేయండి' },
  account: { en: 'Account', hi: 'खाता', te: 'ఖాతా' },
} satisfies Record<string, Record<Lang, string>>;

export type TKey = keyof typeof D;

export const LANGS: [Lang, string][] = [
  ['en', 'English'],
  ['hi', 'हिन्दी'],
  ['te', 'తెలుగు'],
];

export function useT() {
  const lang = useCustomer((s) => s.lang);
  return (k: TKey, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [v, x]) => s.replaceAll(`{${v}}`, String(x)), D[k][lang] ?? D[k].en);
}
