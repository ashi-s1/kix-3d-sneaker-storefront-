import React, { useState } from "react";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { imgSrc, imgSrcSet } from "../../../wix/media";
import { track } from "../../../scripts/analytics";
import type { HeroSlide } from "../../../data/home";

export interface HeroCarouselProps {
  slides: HeroSlide[];
}

/** Interactive 4-slide hero showcase banner composed from design-system Button and IconButton primitives. */
export function HeroCarousel({ slides }: HeroCarouselProps) {
  const [index, setIndex] = useState(0);
  const current = slides[index] ?? slides[0];

  if (!current) return null;

  const prev = () => setIndex((i) => (i - 1 + slides.length) % slides.length);
  const next = () => setIndex((i) => (i + 1) % slides.length);

  const heroSrc = current.imageUrl ? imgSrc(current.imageUrl, 960, 960) : "";
  const heroSrcSet = current.imageUrl ? imgSrcSet(current.imageUrl, [480, 640, 960, 1200]) : "";

  const handleCtaClick = () => {
    track("promotion_clicked", {
      promotion_id: current.id,
      promotion_name: current.headline,
      placement: "hero_carousel",
      slide_index: index,
      product_slug: current.productSlug,
      target_url: current.ctaHref,
    });
  };

  return (
    <section className="kix-hero-banner" aria-label="Featured releases">
      <div className="home-hero-grid">
        <div className="home-hero-copy">
          <p className="m-0 mb-2 text-[11px] font-bold tracking-[0.06em] uppercase text-[#111111]">
            {current.eyebrow}
          </p>
          <h1 className="m-0 kix-display-headline home-hero-title">
            {current.headline}
          </h1>
          <p className="m-0 mt-3 text-[15px] leading-[22px] text-[#6B7280]">
            {current.subtitle}
          </p>
          <div className="mt-6 w-[148px]">
            <Button variant="primary" centered href={current.ctaHref} onClick={handleCtaClick}>
              {current.ctaLabel}
            </Button>
          </div>
        </div>

        <div className="home-hero-media">
          {heroSrc ? (
            <img
              src={heroSrc}
              srcSet={heroSrcSet || undefined}
              sizes="(min-width: 768px) 52vw, 100vw"
              alt={current.imageAlt}
              loading={index === 0 ? "eager" : "lazy"}
              decoding="async"
              className="kix-banner-media-mask"
            />
          ) : (
            <div className="w-full h-full bg-[#EDE3DB]" aria-hidden="true" />
          )}
        </div>
      </div>

      {/* Bottom-left slide dots */}
      <div className="absolute bottom-5 left-6 md:left-14 flex items-center gap-2 z-10">
        {slides.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Show slide ${idx + 1}: ${slide.headline}`}
            aria-pressed={idx === index}
            onClick={() => setIndex(idx)}
            className={`kix-dot ${idx === index ? "kix-dot--active" : ""}`.trim()}
          />
        ))}
      </div>

      {/* Bottom-right prev / next arrows */}
      <div className="absolute bottom-4 right-5 flex items-center gap-2 z-10">
        <IconButton
          icon="chevron-left"
          label="Previous slide"
          variant="circle"
          iconSize={15}
          onClick={prev}
        />
        <IconButton
          icon="chevron-right"
          label="Next slide"
          variant="circle"
          iconSize={15}
          onClick={next}
        />
      </div>
    </section>
  );
}
