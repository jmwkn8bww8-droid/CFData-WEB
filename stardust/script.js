(() => {
  const revealTargets = document.querySelectorAll(
    '.features-section, .about-section, .cta-banner, .card'
  );

  revealTargets.forEach((el) => el.classList.add('reveal'));

  if (!('IntersectionObserver' in window)) {
    revealTargets.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.16, rootMargin: '0px 0px -40px 0px' }
  );

  revealTargets.forEach((el, index) => {
    if (el.classList.contains('card')) {
      el.style.transitionDelay = `${index % 3 * 80}ms`;
    }
    observer.observe(el);
  });
})();
