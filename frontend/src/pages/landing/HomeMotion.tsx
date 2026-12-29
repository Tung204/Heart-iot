'use client';

import { useEffect, useState, type RefObject } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(useGSAP);

/** Motion tăng cường cho bản Connect; nội dung tĩnh vẫn đầy đủ khi chunk lỗi. */
export default function HomeMotion({ scope }: { scope: RefObject<HTMLDivElement | null> }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  useGSAP(() => {
    const root = scope.current;
    if (!mounted || !root || !window.matchMedia) return;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add({ desktop: '(min-width: 900px)', motion: '(prefers-reduced-motion: no-preference)' }, (context) => {
      if (!context.conditions?.desktop || !context.conditions.motion) return;
      root.dataset.motionState = 'active';
      const hero = root.querySelector('.home-hero');
      const desktop = root.querySelector('.public-product__desktop');
      const mobile = root.querySelector('.public-product__mobile');
      const orbit = root.querySelector('.public-product__orbit');
      // Hai tỉ lệ màn hình tách nhẹ theo cuộn để giải thích sản phẩm responsive.
      gsap.to(desktop, {
        y: -40, rotation: 0, rotationY: 0, ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: .6 },
      });
      gsap.to(mobile, {
        y: -85, rotation: 0, ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: .6 },
      });
      gsap.to(orbit, {
        scale: .88, y: 30, ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: .6 },
      });
      // Reveal đánh dấu thứ bậc từng phần, không ẩn cả section hoặc CTA.
      root.querySelectorAll<HTMLElement>('.home-reveal').forEach((section) => {
        const heading = section.querySelector('h2');
        if (heading) gsap.from(heading, {
          y: 30, opacity: .35, duration: .8, ease: 'power3.out', clearProps: 'transform,opacity',
          scrollTrigger: { trigger: heading, start: 'top 90%', once: true },
        });
      });
      const explorer = root.querySelector('.home-explorer__screen');
      gsap.from(explorer, {
        y: 45, rotationX: 6, transformPerspective: 1000, duration: 1.1, ease: 'power3.out', clearProps: 'transform',
        scrollTrigger: { trigger: explorer, start: 'top 90%', once: true },
      });
      gsap.from(root.querySelectorAll('.home-flow__list li'), {
        y: 20, duration: .7, stagger: .12, ease: 'power3.out', clearProps: 'transform',
        scrollTrigger: { trigger: root.querySelector('.home-flow'), start: 'top 85%', once: true },
      });
      // Hướng B: gói tin cam chạy dọc dây tín hiệu (biến CSS --packet 0→1),
      // 3 lượt rồi dừng (≤5 giây, WCAG 2.2.2); chỉ khi sơ đồ vào khung nhìn.
      gsap.fromTo(root.querySelectorAll('.home-flow__list li + li'), { '--packet': 0 }, {
        '--packet': 1, duration: 1.3, ease: 'power1.inOut', repeat: 2, stagger: .45,
        scrollTrigger: { trigger: root.querySelector('.home-flow'), start: 'top 80%', once: true },
      });
      return () => { delete root.dataset.motionState; };
    }, scope);
    let disposed = false;
    const refresh = () => { if (!disposed) ScrollTrigger.refresh(); };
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
  }, { scope, dependencies: [mounted], revertOnUpdate: true });
  return null;
}
