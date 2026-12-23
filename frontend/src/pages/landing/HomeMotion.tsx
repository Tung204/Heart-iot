'use client';

import { useEffect, useState, type RefObject } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(useGSAP);

/**
 * GSAP Overdrive Motion Choreography cho trang công khai:
 * - Thanh tiến độ cuộn siêu mảnh theo ScrollTrigger.
 * - Sân khấu sản phẩm 3D phản hồi con trỏ bằng gsap.quickTo (0 React re-render)
 *   + scrub tách lớp desktop/mobile theo cuộn.
 * - Vẽ đường tín hiệu SVG Thiết bị → Cảnh báo → Người hỗ trợ theo nhịp cuộn.
 * - Staggered entrance cho các thẻ Bento và FAQ; nội dung tĩnh luôn sẵn sàng
 *   nếu reduced-motion hoặc chunk lỗi.
 */
export default function HomeMotion({ scope }: { scope: RefObject<HTMLDivElement | null> }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useGSAP(
    () => {
      const root = scope.current;
      if (!mounted || !root || !window.matchMedia) return;
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();

      media.add(
        {
          desktop: '(min-width: 900px)',
          motion: '(prefers-reduced-motion: no-preference)',
        },
        (context) => {
          if (!context.conditions?.desktop || !context.conditions.motion) return;
          root.dataset.motionState = 'active';

          // 1) Thanh tiến độ đọc toàn trang
          const progress = root.querySelector<HTMLElement>('.home-scroll-progress');
          if (progress) {
            gsap.fromTo(
              progress,
              { scaleX: 0 },
              {
                scaleX: 1,
                ease: 'none',
                scrollTrigger: {
                  trigger: root,
                  start: 'top top',
                  end: 'bottom bottom',
                  scrub: 0.2,
                },
              },
            );
          }

          // 2) Hero 3D Scroll Scrub + Parallax tách lớp
          const hero = root.querySelector<HTMLElement>('.home-hero');
          const stage = root.querySelector<HTMLElement>('.public-product__stage');
          const desktop = root.querySelector<HTMLElement>('.public-product__desktop');
          const mobile = root.querySelector<HTMLElement>('.public-product__mobile');
          const orbit = root.querySelector<HTMLElement>('.public-product__orbit');
          const aura = root.querySelector<HTMLElement>('.public-product__aura');

          if (hero && desktop) {
            gsap.to(desktop, {
              y: -48,
              rotation: 0,
              rotationY: 0,
              ease: 'none',
              scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.55 },
            });
          }
          if (hero && mobile) {
            gsap.to(mobile, {
              y: -96,
              rotation: 0,
              ease: 'none',
              scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.55 },
            });
          }
          if (hero && orbit) {
            gsap.to(orbit, {
              scale: 0.86,
              rotation: 18,
              y: 36,
              ease: 'none',
              scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.65 },
            });
          }
          if (hero && aura) {
            gsap.to(aura, {
              scale: 1.18,
              y: 44,
              ease: 'none',
              scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.7 },
            });
          }

          // 3) 3D Magnetic Pointer Tilt cho sân khấu sản phẩm (zero React state)
          let onPointerMove: ((event: PointerEvent) => void) | null = null;
          let onPointerLeave: (() => void) | null = null;
          if (hero && stage && desktop && mobile) {
            const tiltX = gsap.quickTo(stage, 'rotationY', { duration: 0.7, ease: 'power3.out' });
            const tiltY = gsap.quickTo(stage, 'rotationX', { duration: 0.7, ease: 'power3.out' });
            const mobX = gsap.quickTo(mobile, 'x', { duration: 0.85, ease: 'power3.out' });

            onPointerMove = (event: PointerEvent) => {
              if (event.pointerType !== 'mouse') return;
              const rect = hero.getBoundingClientRect();
              const nx = (event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
              const ny = (event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
              tiltX(nx * 9);
              tiltY(-ny * 6.5);
              mobX(nx * 18);
            };
            onPointerLeave = () => {
              tiltX(0);
              tiltY(0);
              mobX(0);
            };
            hero.addEventListener('pointermove', onPointerMove, { passive: true });
            hero.addEventListener('pointerleave', onPointerLeave);
          }

          // 4) Section heading reveals
          root.querySelectorAll<HTMLElement>('.home-reveal').forEach((section) => {
            const heading = section.querySelector('h2');
            if (heading) {
              gsap.from(heading, {
                y: 34,
                opacity: 0.25,
                duration: 0.85,
                ease: 'power3.out',
                clearProps: 'transform,opacity',
                scrollTrigger: { trigger: heading, start: 'top 90%', once: true },
              });
            }
          });

          // 5) Cinema Explorer Tab Strip & Stage Reveal
          const explorerTabs = root.querySelectorAll('.home-explorer__tabs button');
          if (explorerTabs.length) {
            gsap.from(explorerTabs, {
              y: 26,
              opacity: 0.35,
              duration: 0.72,
              stagger: 0.08,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
              scrollTrigger: { trigger: root.querySelector('.home-explorer'), start: 'top 86%', once: true },
            });
          }
          const explorerPanel = root.querySelector('.home-explorer__panel');
          if (explorerPanel) {
            gsap.from(explorerPanel, {
              y: 48,
              rotationX: 5,
              scale: 0.97,
              transformPerspective: 1100,
              duration: 1.05,
              ease: 'power3.out',
              clearProps: 'transform',
              scrollTrigger: { trigger: explorerPanel, start: 'top 88%', once: true },
            });
          }

          // 6) Animated SVG Signal Path + Bento Cards
          const signalLine = root.querySelector<SVGLineElement>('.home-flow__signal');
          if (signalLine) {
            gsap.fromTo(
              signalLine,
              { strokeDashoffset: 440 },
              {
                strokeDashoffset: 0,
                duration: 1.25,
                ease: 'power2.out',
                scrollTrigger: { trigger: root.querySelector('.home-flow'), start: 'top 84%', once: true },
              },
            );
          }
          const flowItems = root.querySelectorAll('.home-flow__list li');
          if (flowItems.length) {
            gsap.from(flowItems, {
              y: 24,
              scale: 0.96,
              duration: 0.75,
              stagger: 0.14,
              ease: 'power3.out',
              clearProps: 'transform',
              scrollTrigger: { trigger: root.querySelector('.home-flow'), start: 'top 84%', once: true },
            });
          }
          const permCards = root.querySelectorAll('.home-perm-card');
          if (permCards.length) {
            gsap.from(permCards, {
              y: 28,
              duration: 0.75,
              stagger: 0.14,
              ease: 'power3.out',
              clearProps: 'transform',
              scrollTrigger: { trigger: root.querySelector('.home-permissions'), start: 'top 86%', once: true },
            });
          }

          return () => {
            if (hero && onPointerMove) hero.removeEventListener('pointermove', onPointerMove);
            if (hero && onPointerLeave) hero.removeEventListener('pointerleave', onPointerLeave);
            if (stage) gsap.set(stage, { clearProps: 'transform' });
            if (mobile) gsap.set(mobile, { clearProps: 'transform' });
            delete root.dataset.motionState;
          };
        },
        scope,
      );

      let disposed = false;
      const refresh = () => {
        if (!disposed) ScrollTrigger.refresh();
      };
      void document.fonts?.ready.then(refresh);
      const images = Array.from(root.querySelectorAll('img'));
      images.forEach((image) => image.addEventListener('load', refresh));
      root.addEventListener('toggle', refresh, true);

      return () => {
        disposed = true;
        images.forEach((image) => image.removeEventListener('load', refresh));
        root.removeEventListener('toggle', refresh, true);
        media.revert();
      };
    },
    { scope, dependencies: [mounted], revertOnUpdate: true },
  );

  return null;
}
