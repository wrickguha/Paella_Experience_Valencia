import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import SectionWrapper from './SectionWrapper';
import { fetchTestimonials, type Testimonial } from '@/services/api';

export default function Testimonials() {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedReviewId, setExpandedReviewId] = useState<number | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const hasCarousel = items.length > 3;

  useEffect(() => {
    setLoading(true);
    setExpandedReviewId(null);
    fetchTestimonials(i18n.language)
      .then(fetchedItems => {
        setItems(fetchedItems);
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [i18n.language]);

  const scrollCarousel = (direction: -1 | 1) => {
    const carousel = carouselRef.current;
    const firstCard = carousel?.firstElementChild;
    if (!carousel || !(firstCard instanceof HTMLElement)) return;
    const gap = Number.parseFloat(getComputedStyle(carousel).columnGap) || 0;
    carousel.scrollBy({ left: direction * (firstCard.offsetWidth + gap), behavior: 'smooth' });
  };

  const handleCarouselKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      scrollCarousel(event.key === 'ArrowLeft' ? -1 : 1);
    }
  };

  return (
    <SectionWrapper className="bg-neutral-cream">
      <div className="text-center mb-16">
        <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-neutral-dark mb-4">
          {t('testimonials.title')}
        </h2>
        <p className="text-lg text-neutral-gray font-body max-w-2xl mx-auto">
          {t('testimonials.subtitle')}
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="mx-auto max-w-3xl rounded-3xl border border-primary/10 bg-white/70 px-6 py-12 text-center shadow-sm">
          <p className="font-heading text-xl font-semibold text-neutral-dark">No Testimonials found</p>
        </div>
      ) : (
        <>
          <div
            ref={carouselRef}
            className={hasCarousel
              ? 'mx-auto flex max-w-5xl snap-x snap-mandatory gap-8 overflow-x-auto overflow-y-hidden scroll-smooth pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
              : 'mx-auto grid max-w-5xl grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3'}
            role={hasCarousel ? 'region' : undefined}
            aria-label={hasCarousel ? t('testimonials.carouselLabel', 'Guest testimonials') : undefined}
            aria-roledescription={hasCarousel ? t('testimonials.carousel', 'carousel') : undefined}
            tabIndex={hasCarousel ? 0 : undefined}
            onKeyDown={hasCarousel ? handleCarouselKeyDown : undefined}
          >
          {items.map((item, index) => {
            const isExpanded = expandedReviewId === item.id;
            const hasLongReview = item.review.length > 100;
            return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.15, duration: 0.5 }}
              className={`card flex h-full flex-col ${hasCarousel ? 'w-full flex-none snap-start md:w-[calc(50%_-_1rem)] lg:w-[calc(33.333333%_-_1.333333rem)]' : ''}`}
              role={hasCarousel ? 'group' : undefined}
              aria-roledescription={hasCarousel ? t('testimonials.slide', 'slide') : undefined}
            >
              <div className="flex items-center gap-1 mb-4">
                {Array.from({ length: item.rating }).map((_, i) => (
                  <span key={i} className="text-secondary text-lg">★</span>
                ))}
              </div>

              <p className={`text-neutral-dark font-body text-sm leading-relaxed italic ${isExpanded ? '' : 'line-clamp-4'}`}>
                "{item.review}"
              </p>

              {hasLongReview && (
                <button
                  type="button"
                  className="mt-2 mb-5 self-start text-sm font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedReviewId(isExpanded ? null : item.id)}
                >
                  {isExpanded
                    ? t('testimonials.readLess', 'Read less')
                    : t('testimonials.readMore', 'Read more')}
                </button>
              )}

              <div className="mt-auto flex items-center gap-3 pt-6">
                <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center overflow-hidden">
                  {item.avatar ? (
                    <img src={item.avatar} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-primary font-heading font-bold text-sm">
                      {item.name.charAt(0)}
                    </span>
                  )}
                </div>
                <div>
                  <p className="font-heading font-semibold text-sm text-neutral-dark">{item.name}</p>
                  <p className="text-xs text-neutral-gray">{item.location}</p>
                </div>
              </div>
            </motion.div>
            );
          })}
          </div>
        </>
      )}
    </SectionWrapper>
  );
}

