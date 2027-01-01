import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type AppLocale = 'en' | 'am' | 'om';

const LOCALE_KEY = 'agri-connect.locale';

const translations = {
  en: {
    brandTag: 'AGRI CONNECT',
    heroTitle: 'Fresh harvest,\ndirect trade.',
    heroSubtitle: 'Direct wholesale trade for Ethiopian cooperatives, commercial farms, and B2B buyers.',
    createAccount: 'Create an account',
    signIn: 'Sign in',
    signOut: 'Sign out',
    welcomeBack: 'Welcome back',
    signInSubtitle: 'Sign in with your phone number or email address.',
    phoneOrEmail: 'Phone number or email',
    password: 'Password',
    forgotPassword: 'Forgot password?',
    newToApp: 'New to Agri Connect?',
    language: 'Language',
    marketplaceEyebrow: 'B2B Marketplace',
    freshSupply: 'Fresh farm supply',
    buyerSubtitle: 'Source bulk produce directly from cooperatives and commercial farms.',
    myOrders: 'My orders',
    messages: 'Messages',
    cart: 'Cart',
    profile: 'Profile',
    marketSnapshot: 'Local market snapshot',
    availableProduce: 'Available produce',
    regionalSupply: 'Regional supply analytics',
    orderTracking: 'Order tracking',
    handoverPinLabel: 'Buyer handover PIN',
    handoverPinHint: 'Share this 4-digit PIN with the transporter only when goods arrive.',
    deliveryFeeLabel: 'Delivery fee',
    verificationDoc: 'Verification document',
    uploadDoc: 'Upload license or ID',
    farmerWorkspace: 'Farmer workspace',
    addProduct: 'Add new product',
    myProducts: 'My products',
    recentOrders: 'Recent orders',
    transporterDispatch: 'Transporter dispatch',
    availableDeliveries: 'Available deliveries',
    assignedToMe: 'Assigned to me',
    adminConsole: 'Admin console',
    platformOverview: 'Platform overview'
  },
  am: {
    brandTag: 'አግሪ ኮኔክት',
    heroTitle: 'ትኩስ ምርት፣\nቀጥታ ንግድ።',
    heroSubtitle: 'ለኢትዮጵያ የገበሬ ማህበራት፣ እርሻዎች እና የጅምላ ገዢዎች ቀጥታ የግብይት መድረክ።',
    createAccount: 'መለያ ይፍጠሩ',
    signIn: 'ይግቡ',
    signOut: 'ይውጡ',
    welcomeBack: 'እንኳን ደህና መጡ',
    signInSubtitle: 'በስልክ ቁጥር ወይም በኢሜይል ይግቡ።',
    phoneOrEmail: 'ስልክ ቁጥር ወይም ኢሜይል',
    password: 'የይለፍ ቃል',
    forgotPassword: 'የይለፍ ቃል ረሱ?',
    newToApp: 'አዲስ ተጠቃሚ ነዎት?',
    language: 'ቋንቋ',
    marketplaceEyebrow: 'የB2B ገበያ',
    freshSupply: 'ትኩስ የእርሻ ምርት',
    buyerSubtitle: 'ከገበሬ ማህበራት እና ከእርሻዎች በቀጥታ በጅምላ ይግዙ።',
    myOrders: 'ትዕዛዞቼ',
    messages: 'መልዕክቶች',
    cart: 'ጋሪ',
    profile: 'መገለጫ',
    marketSnapshot: 'የገበያ ዋጋ ሁኔታ',
    availableProduce: 'የሚሸጡ ምርቶች',
    regionalSupply: 'የክልል አቅርቦት ትንተና',
    orderTracking: 'የትዕዛዝ ክትትል',
    handoverPinLabel: 'የመረከቢያ ፒን ኮድ',
    handoverPinHint: 'ይህን 4 አሃዝ ፒን ምርቱ ሲደርስ ለአጓጓዡ ብቻ ይስጡ።',
    deliveryFeeLabel: 'የመላኪያ ክፍያ',
    verificationDoc: 'የማረጋገጫ ሰነድ',
    uploadDoc: 'ፈቃድ ወይም መታወቂያ ይጫኑ',
    farmerWorkspace: 'የገበሬ ስራ ቦታ',
    addProduct: 'አዲስ ምርት ያክሉ',
    myProducts: 'ምርቶቼ',
    recentOrders: 'የቅርብ ጊዜ ትዕዛዞች',
    transporterDispatch: 'የትራንስፖርት ስራ',
    availableDeliveries: 'ክፍት የመላኪያ ስራዎች',
    assignedToMe: 'የተመደቡልኝ ስራዎች',
    adminConsole: 'የአስተዳዳሪ መቆጣጠሪያ',
    platformOverview: 'አጠቃላይ ሁኔታ'
  },
  om: {
    brandTag: 'AGRI CONNECT',
    heroTitle: 'Oomisha haaraa,\ndaldala kallattii.',
    heroSubtitle: 'Waldaalee qonnaan bultootaa fi bittoota B2B Itoophiyaatiif gabaa kallattii.',
    createAccount: 'Herrega bani',
    signIn: 'Seeni',
    signOut: 'Ba’i',
    welcomeBack: 'Baga nagaan dhuftan',
    signInSubtitle: 'Lakkoofsa bilbilaa ykn imeeliidhaan seenaa.',
    phoneOrEmail: 'Lakkoofsa bilbilaa ykn imeelii',
    password: 'Jecha darbii',
    forgotPassword: 'Jecha darbii dagattee?',
    newToApp: 'Haaraa dhaa?',
    language: 'Afaan',
    marketplaceEyebrow: 'Gabaa B2B',
    freshSupply: 'Oomisha qonnaa haaraa',
    buyerSubtitle: 'Oomisha jumlaa waldaalee fi qonnaan bultootarraa kallattiin bitadhaa.',
    myOrders: 'Ajaja koo',
    messages: 'Ergaawwan',
    cart: 'Gaarii',
    profile: 'Piroofaayilii',
    marketSnapshot: 'Haala gatii gabaa',
    availableProduce: 'Oomishaalee jiran',
    regionalSupply: 'Xiinxala dhiyeessii naannoo',
    orderTracking: 'Hordoffii ajajaa',
    handoverPinLabel: 'PIN harkaan fuudhaa',
    handoverPinHint: 'Lakkoofsa PIN dijiitii 4 kana yeroo oomishni gahu qofa geejjibaa kenni.',
    deliveryFeeLabel: 'Kaffaltii geejjibaa',
    verificationDoc: 'Waraqaa mirkaneessaa',
    uploadDoc: 'Hayyama ykn eenyummeessaa olkaa’i',
    farmerWorkspace: 'Bakka hojii qonnaan bulaa',
    addProduct: 'Oomisha haaraa dabali',
    myProducts: 'Oomishaalee koo',
    recentOrders: 'Ajajawwan dhihoo',
    transporterDispatch: 'Tajaajila geejjibaa',
    availableDeliveries: 'Geejjiba qophaa’e',
    assignedToMe: 'Hojii naaf kenname',
    adminConsole: 'To’annoo bulchaa',
    platformOverview: 'Haala waliigalaa'
  }
} as const;

export type TranslationKey = keyof typeof translations.en;

interface LanguageContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => Promise<void>;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

async function readSavedLocale(): Promise<AppLocale | null> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof window === 'undefined' ? null : window.localStorage.getItem(LOCALE_KEY))
      : await SecureStore.getItemAsync(LOCALE_KEY);
    if (raw === 'en' || raw === 'am' || raw === 'om') return raw;
    return null;
  } catch {
    return null;
  }
}

async function persistLocale(locale: AppLocale) {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.localStorage.setItem(LOCALE_KEY, locale);
      return;
    }
    await SecureStore.setItemAsync(LOCALE_KEY, locale);
  } catch {
    // Ignore storage unavailability.
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>('en');

  useEffect(() => {
    void readSavedLocale().then(saved => {
      if (saved) setLocaleState(saved);
    });
  }, []);

  const setLocale = useCallback(async (next: AppLocale) => {
    setLocaleState(next);
    await persistLocale(next);
  }, []);

  const t = useCallback((key: TranslationKey) => translations[locale][key] ?? translations.en[key], [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used within LanguageProvider');
  return value;
}
