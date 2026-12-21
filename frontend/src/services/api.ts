import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

/** Converts a 24-hour time string (e.g. "17:00" or "17:00:00") to 12-hour AM/PM format. */
export function to12Hour(time24: string): string {
  const [hourStr, minute] = time24.substring(0, 5).split(':');
  const hour = parseInt(hourStr, 10);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minute} ${period}`;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Shared domain types ────────────────────────────────────────────
export type LocationId = string;

export interface CalendarEvent {
  date: string;
  endDate?: string;
  locationId: LocationId;
  locationNumericId: number;
  experienceId: number;
  locationName: string;
  time: string;
  endTime?: string;
  spotsLeft: number;
  pricePerPerson: number;
  image: string;
  gallery: string[];
  address: string;
  maps_link: string | null;
  features: string[];
}

// ── Internal types (backend response shapes) ───────────────────────
interface ApiLocation {
  id: number;
  name: string;
  image: string | null;
  hero_image: string | null;
  gallery: string[];
  price: number | null;
  address: string;
  maps_link: string | null;
  features: string[];
}

interface ApiExperience {
  id: number;
  location: { id: number } | null;
}

interface BackendCalendarEvent {
  date: string;
  end_date?: string | null;
  location_id: number;
  location: string;
  experience_id: number | null;
  experience_price: number;
  start_time: string;
  end_time: string;
  available_slots: number;
  is_available: boolean;
}

// ── Location data cache (fetched once per session) ─────────────────
let _locationCache: ApiLocation[] | null = null;
let _experienceCache: ApiExperience[] | null = null;

async function getLocations(): Promise<ApiLocation[]> {
  if (_locationCache) return _locationCache;
  const res = await apiClient.get('/locations', { params: { lang: 'en' } });
  _locationCache = res.data.data as ApiLocation[];
  return _locationCache;
}

async function getExperiences(): Promise<ApiExperience[]> {
  if (_experienceCache) return _experienceCache;
  const res = await apiClient.get('/experiences', { params: { lang: 'en' } });
  _experienceCache = res.data.data as ApiExperience[];
  return _experienceCache;
}

export function slugFromName(name: string): string {
  const normalized = name.toLowerCase().trim();
  if (normalized === 'bloom gallery') return 'bloom';
  if (normalized === 'casa magnolia' || normalized === 'casa mangolia') return 'magnolia';
  
  return normalized
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function getFullImageUrl(path: string | null): string {
  if (!path) return '';
  if (path.startsWith('http')) {
    // Strip the backend origin so the browser uses Vite's /storage proxy in dev
    // and the same-domain path in production
    try {
      return new URL(path).pathname;
    } catch {
      return path;
    }
  }
  const baseUrl = API_BASE_URL.replace('/api', '');
  return `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function isVideoUrl(url: string): boolean {
  try {
    return /\.(mp4|mov|webm)$/i.test(new URL(url, window.location.origin).pathname);
  } catch {
    return /\.(mp4|mov|webm)(?:$|[?#])/i.test(url);
  }
}

// ── Calendar API ───────────────────────────────────────────────────
/**
 * Fetch all available CalendarEvents for a given month (0-indexed, JS convention).
 */
export async function fetchCalendarMonth(year: number, month: number): Promise<CalendarEvent[]> {
  const [calRes, locations] = await Promise.all([
    apiClient.get('/calendar', { params: { year, month: month + 1 } }), // API uses 1-indexed months
    getLocations(),
  ]);

  const raw: BackendCalendarEvent[] = calRes.data.data.events ?? [];

  return raw
    .filter((e) => e.is_available)
    .map((e) => {
      const loc = locations.find((l) => l.id === e.location_id);
      const primaryImage = getFullImageUrl(loc?.image ?? loc?.hero_image ?? loc?.gallery?.[0] ?? '');
      const galleryImages = (loc?.gallery ?? []).map(getFullImageUrl).filter(Boolean);
      // Build the full gallery: primary image first, then any additional gallery images
      const allImages = primaryImage
        ? [primaryImage, ...galleryImages.filter((g) => g !== primaryImage)]
        : galleryImages;
      return {
        date: e.date,
        ...(e.end_date ? { endDate: e.end_date } : {}),
        locationId: slugFromName(e.location),
        locationNumericId: e.location_id,
        experienceId: e.experience_id ?? 0,
        locationName: e.location,
        time: to12Hour(e.start_time), // "17:00:00" → "5:00 PM"
        ...(e.end_date ? { endTime: to12Hour(e.end_time) } : {}),
        spotsLeft: e.available_slots,
        pricePerPerson: e.experience_price || loc?.price || 59,
        image: primaryImage,
        gallery: allImages,
        address: loc?.address ?? '',
        maps_link: loc?.maps_link ?? null,
        features: loc?.features ?? [],
      };
    });
}

// ── Locations API (public) ────────────────────────────────────────
export interface LocationSchedule {
  day_of_week: number | null;
  date: string | null;
  end_date: string | null;
  start_time: string;
  end_time: string;
}

export interface FrontendLocation {
  id: number;
  name: string;
  subtitle: string | null;
  description: string;
  address: string;
  maps_link: string | null;
  image: string | null;
  hero_image: string | null;
  gallery: string[];
  availability_type: string;
  category: string;
  category_id: number | null;
  category_name: string;
  price: number | null;
  features: string[];
  schedules: LocationSchedule[];
  is_active?: boolean;
  experience_is_active?: boolean;
}

export interface FrontendExperienceCategory {
  id: number;
  slug: string;
  name: string;
  name_en: string;
  name_es: string | null;
  sort_order: number;
}

export async function fetchExperienceCategories(lang = 'en'): Promise<FrontendExperienceCategory[]> {
  const res = await apiClient.get('/experience-categories', { params: { lang } });
  return res.data.data as FrontendExperienceCategory[];
}

export async function fetchLocations(lang = 'en'): Promise<FrontendLocation[]> {
  const res = await apiClient.get('/locations', { params: { lang } });
  const data = res.data.data as FrontendLocation[];
  return data.map((loc) => ({
    ...loc,
    image: getFullImageUrl(loc.image),
    hero_image: getFullImageUrl(loc.hero_image),
    gallery: (loc.gallery || []).map(getFullImageUrl),
  }));
}

// ── Testimonials API ──────────────────────────────────────────────
export interface Testimonial {
  id: number;
  name: string;
  location: string;
  review: string;
  rating: number;
  avatar: string | null;
}

export async function fetchTestimonials(lang = 'en'): Promise<Testimonial[]> {
  const res = await apiClient.get('/testimonials', { params: { lang } });
  return res.data.data as Testimonial[];
}

export interface SubmitTestimonialPayload {
  name: string;
  location?: string;
  review: string;
  rating: number;
}

export async function submitTestimonial(data: SubmitTestimonialPayload): Promise<Testimonial> {
  const res = await apiClient.post('/testimonials', data);
  return res.data.data as Testimonial;
}

// ── FAQ API ───────────────────────────────────────────────────────
export interface FaqItem {
  id: number;
  question: string;
  answer: string;
}

export async function fetchFaqs(lang = 'en'): Promise<FaqItem[]> {
  const res = await apiClient.get('/faqs', { params: { lang } });
  return res.data.data as FaqItem[];
}

// ── Gallery API ────────────────────────────────────────────────────
export interface GalleryImage {
  id: number;
  src: string;
  alt: string;
  categoryId: number | null;
  categorySlug: string | null;
  categoryName: string;
}

export interface GalleryCategory {
  id: number;
  slug: string;
  name: string;
  imageCount: number;
}

export async function fetchGallery(category?: string, lang = 'en'): Promise<GalleryImage[]> {
  const res = await apiClient.get('/gallery', { params: { ...(category ? { category } : {}), lang } });
  return (res.data.data as {
    id: number;
    image: string;
    alt: string;
    category_id: number | null;
    category_slug: string | null;
    category_name: string | null;
  }[]).map((img) => ({
    id: img.id,
    src: img.image,
    alt: img.alt,
    categoryId: img.category_id,
    categorySlug: img.category_slug,
    categoryName: img.category_name || '',
  }));
}

export async function fetchGalleryCategories(lang = 'en'): Promise<GalleryCategory[]> {
  const res = await apiClient.get('/gallery/categories', { params: { lang } });
  return (res.data.data as { id: number; slug: string; name: string; image_count: number }[]).map((category) => ({
    id: category.id,
    slug: category.slug,
    name: category.name,
    imageCount: category.image_count,
  }));
}

// ── User Auth API ──────────────────────────────────────────────────
export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface UserBooking {
  id: number;
  reference: string;
  date: string;
  time: string;
  location: string;
  experience: string;
  guests: number;
  total_price: string;
  payment_status: string;
  created_at: string;
}

export const authApi = {
  register: (data: { name: string; email: string; phone?: string; password: string; password_confirmation: string }) =>
    apiClient.post<AuthResponse>('/register', data),
  login: (data: { email: string; password: string }) =>
    apiClient.post<AuthResponse>('/login', data),
  getUser: () => apiClient.get<AuthUser>('/user'),
  logout: () => apiClient.post('/logout'),
  updateProfile: (data: Record<string, string>) => apiClient.put('/profile/update', data),
  getBookings: () => apiClient.get<{ data: UserBooking[] }>('/user/bookings'),
};

// ── Legacy typed API methods ───────────────────────────────────────
export interface Experience {
  id: number;
  name: string;
  description: string;
  price: number;
  duration: string;
  features: string[];
  image: string;
}

export const experienceApi = {
  getAll: (lang = 'en') => apiClient.get<Experience[]>('/experiences', { params: { lang } }),
  getById: (id: number, lang = 'en') => apiClient.get<Experience>(`/experiences/${id}`, { params: { lang } }),
};

export const bookingApi = {
  create: (payload: Record<string, unknown>) => apiClient.post('/booking/create', payload),
};

export const paymentApi = {
  // PayPal
  createOrder: (bookingId: number) =>
    apiClient.post('/payment/create-order', { booking_id: bookingId }),
  capture: (orderId: string) =>
    apiClient.post('/payment/capture', { order_id: orderId }),
  validateCoupon: (code: string) => apiClient.get('/coupons/validate', { params: { code } }),
  // Stripe
  stripeCreateSession: (bookingId: number) =>
    apiClient.post('/payment/stripe/create-session', { booking_id: bookingId }),
  stripeCapture: (sessionId: string) =>
    apiClient.post('/payment/stripe/capture', { session_id: sessionId }),
};

// ── About API ──────────────────────────────────────────────────────
export interface AboutSection {
  id: number;
  section_key: string;
  title: string | null;
  subtitle: string | null;
  content: string | null;
  image: string | null;
  cta_text: string | null;
  cta_link: string | null;
  sort_order: number;
}

export interface AboutData {
  hero?: AboutSection;
  story?: AboutSection;
  philosophy?: AboutSection;
  differentiators?: AboutSection[];
  team?: AboutSection;
  whylove?: AboutSection[];
  cta?: AboutSection;
  [key: string]: AboutSection | AboutSection[] | undefined;
}

export async function fetchAbout(lang = 'en'): Promise<AboutData> {
  const res = await apiClient.get('/about', { params: { lang } });
  const data = res.data.data as AboutData;

  if (data.hero && data.hero.image) data.hero.image = getFullImageUrl(data.hero.image);
  if (data.story && data.story.image) data.story.image = getFullImageUrl(data.story.image);
  if (data.philosophy && data.philosophy.image) data.philosophy.image = getFullImageUrl(data.philosophy.image);
  if (data.team && data.team.image) data.team.image = getFullImageUrl(data.team.image);
  if (data.cta && data.cta.image) data.cta.image = getFullImageUrl(data.cta.image);

  if (Array.isArray(data.differentiators)) {
    data.differentiators.forEach((d) => {
      if (d.image) d.image = getFullImageUrl(d.image);
    });
  }
  if (Array.isArray(data.whylove)) {
    data.whylove.forEach((w) => {
      if (w.image) w.image = getFullImageUrl(w.image);
    });
  }

  return data;
}

// ── Contact ────────────────────────────────────────────────────────

export async function fetchContactSettings(): Promise<Record<string, string>> {
  const res = await apiClient.get('/settings', { params: { group: 'contact' } });
  return res.data.data as Record<string, string>;
}

export async function fetchSettings(group?: string): Promise<Record<string, string>> {
  const res = await apiClient.get('/settings', { params: { group } });
  return res.data.data as Record<string, string>;
}

export async function sendContactMessage(data: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  await apiClient.post('/contact', data);
}

// ── Activities API ─────────────────────────────────────────────────
export interface ActivityItem {
  id: number;
  title: string;
  description: string | null;
  icon: string;
}

export async function fetchActivities(lang = 'en'): Promise<ActivityItem[]> {
  const res = await apiClient.get('/activities', { params: { lang } });
  return res.data.data as ActivityItem[];
}

// ── Community API ──────────────────────────────────────────────────
export interface CommunityMember {
  id: number;
  name: string;
  bio: string | null;
  avatar: string | null;
  country: string | null;
  joined_at: string | null;
}

export async function fetchCommunityMembers(): Promise<CommunityMember[]> {
  const res = await apiClient.get('/community');
  return res.data.data as CommunityMember[];
}

export async function joinCommunity(data: {
  name: string;
  email: string;
  bio?: string;
  phone?: string;
  country?: string;
}): Promise<void> {
  await apiClient.post('/community/join', data);
}

// ── Language Sessions API ──────────────────────────────────────────
export interface LanguageSessionItem {
  id: number;
  title: string;
  description: string | null;
  language_type: 'spanish' | 'english' | 'both';
  skill_level: string | null;
  audio_url?: string | null;
}

export interface LevelTestItem {
  id: number;
  title: string;
  title_en: string;
  title_es: string;
  description: string | null;
  language_type: 'spanish' | 'english' | 'both';
  skill_level: string | null;
  audio_url: string | null;
}

export async function fetchLanguageSessions(lang = 'en'): Promise<LanguageSessionItem[]> {
  const res = await apiClient.get('/languages', { params: { lang } });
  return res.data.data as LanguageSessionItem[];
}

export async function fetchLevelTests(lang = 'en'): Promise<LevelTestItem[]> {
  const res = await apiClient.get('/level-tests', { params: { lang } });
  return res.data.data as LevelTestItem[];
}

export async function joinLanguageSession(data: {
  name: string;
  email: string;
  language_type: 'spanish' | 'english' | 'both';
  skill_level?: string;
  audio?: File | null;
}): Promise<void> {
  const fd = new FormData();
  fd.append('name', data.name);
  fd.append('email', data.email);
  fd.append('language_type', data.language_type);
  if (data.skill_level) fd.append('skill_level', data.skill_level);
  if (data.audio) fd.append('audio', data.audio);

  await apiClient.post('/language/join', fd, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
}

// ── Lead Tracking API ──────────────────────────────────────────────
export async function trackLead(data: {
  source: 'whatsapp' | 'community_cta' | 'community_join' | 'language_join' | 'contact' | 'blog_newsletter';
  name?: string;
  email?: string;
  phone?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await apiClient.post('/leads', data);
}

// ── Blog API ──────────────────────────────────────────────────────
export interface BlogPost {
  id: number;
  title: string;
  title_en: string;
  title_es?: string;
  slug: string;
  excerpt: string;
  excerpt_en?: string;
  excerpt_es?: string;
  content: string;
  featured_image: string | null;
  additional_images: string[];
  author_name: string;
  author_avatar: string | null;
  author_role: string;
  reading_time: string;
  is_featured: boolean;
  published_at: string | null;
  views_count: number;
  category: { id: number; name: string; slug: string } | null;
}

export interface BlogCategory {
  id: number;
  name: string;
  name_en: string;
  name_es?: string;
  slug: string;
  description: string | null;
  posts_count: number;
}

export interface BlogListResponse {
  featured: BlogPost | null;
  posts: BlogPost[];
  pagination: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export async function fetchBlogPosts(params?: {
  category?: string;
  search?: string;
  lang?: string;
  page?: number;
  per_page?: number;
}): Promise<BlogListResponse> {
  const res = await apiClient.get('/blog', { params });
  const data = res.data.data;
  return {
    featured: data.featured
      ? {
          ...data.featured,
          featured_image: getFullImageUrl(data.featured.featured_image),
          additional_images: (data.featured.additional_images || []).map(getFullImageUrl),
        }
      : null,
    posts: (data.posts || []).map((p: BlogPost) => ({
      ...p,
      featured_image: getFullImageUrl(p.featured_image),
      additional_images: (p.additional_images || []).map(getFullImageUrl),
      author_avatar: getFullImageUrl(p.author_avatar),
    })),
    pagination: data.pagination,
  };
}

export async function fetchBlogCategories(lang = 'en'): Promise<BlogCategory[]> {
  const res = await apiClient.get('/blog/categories', { params: { lang } });
  return res.data.data as BlogCategory[];
}

export async function fetchBlogPostBySlug(slug: string, lang = 'en'): Promise<{
  post: BlogPost;
  related: BlogPost[];
}> {
  const res = await apiClient.get(`/blog/${slug}`, { params: { lang } });
  const data = res.data.data;
  return {
    post: {
      ...data.post,
      featured_image: getFullImageUrl(data.post.featured_image),
      additional_images: (data.post.additional_images || []).map(getFullImageUrl),
      author_avatar: getFullImageUrl(data.post.author_avatar),
    },
    related: (data.related || []).map((p: BlogPost) => ({
      ...p,
      featured_image: getFullImageUrl(p.featured_image),
      additional_images: (p.additional_images || []).map(getFullImageUrl),
      author_avatar: getFullImageUrl(p.author_avatar),
    })),
  };
}

export async function subscribeNewsletter(email: string): Promise<void> {
  await apiClient.post('/leads', {
    source: 'blog_newsletter',
    email,
  });
}

export default apiClient;
