import { useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { projects, type Project } from '../content';
import { useCarousel } from '../useCarousel';
import { SectionHeader } from './SectionHeader';

const TURN_MS = 340;
const TURN_EASE = 'cubic-bezier(.2,.7,.2,1)';
const TURN_SHIFT = 5; // percent of the chapter's width
const SWIPE_MIN_PX = 50;

const pad = (n: number) => String(n).padStart(2, '0');

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

function ExternalLink({ href, label, title }: { href: string; label: string; title: string }) {
  return (
    <a className="chapter__link" href={href} target="_blank" rel="noopener noreferrer">
      {label} <span aria-hidden="true">→</span>
      <span className="sr-only"> for {title} (opens in a new tab)</span>
    </a>
  );
}

interface ChapterProps {
  project: Project;
  index: number;
  count: number;
  current: boolean;
  eager: boolean;
  reducedMotion: boolean;
  chapterRef: (el: HTMLDivElement | null) => void;
}

function Chapter({ project, index, count, current, eager, reducedMotion, chapterRef }: ChapterProps) {
  const { image, video } = project;
  const titleId = `chapter-${index}-title`;

  let media;
  if (video && !reducedMotion) {
    media = <video className="chapter__media" src={video} poster={image?.src} muted autoPlay loop playsInline aria-label={image?.alt} />;
  } else if (image) {
    media = (
      <img
        className="chapter__media"
        src={image.src}
        alt={image.alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
    );
  } else {
    media = (
      <div className="chapter__placeholder" aria-hidden="true">
        <span className="chapter__placeholder-chip">Screenshot coming soon</span>
      </div>
    );
  }

  return (
    <div
      ref={chapterRef}
      className={`chapter${current ? ' is-current' : ''}`}
      role="group"
      aria-roledescription="slide"
      aria-label={`Chapter ${index + 1} of ${count}: ${project.title}`}
      aria-hidden={!current}
      inert={!current}
      tabIndex={-1}
    >
      <figure className="chapter__frame" style={{ background: image?.backdrop }}>
        {media}
        <span className="chapter__tag" aria-hidden="true">
          Chapter {pad(index + 1)}
        </span>
        {project.inProgress && (
          <span className="chapter__badge" aria-hidden="true">
            In progress
          </span>
        )}
      </figure>

      <div className="chapter__body">
        <p className="chapter__kind">
          {project.kind}
          {project.inProgress && <span className="chapter__status"> — In progress</span>}
        </p>
        <h3 id={titleId} className="chapter__title display">
          {project.title}
        </h3>
        <div className="chapter__bar" aria-hidden="true" />
        <p className="chapter__summary">{project.summary}</p>
        {project.details && <p className="chapter__details">{project.details}</p>}
        {project.stack.length > 0 && (
          <ul className="chapter__stack" aria-label="Built with">
            {project.stack.map((tech) => (
              <li key={tech}>{tech}</li>
            ))}
          </ul>
        )}
        {(project.liveUrl || project.sourceUrl) && (
          <div className="chapter__links">
            {project.liveUrl && <ExternalLink href={project.liveUrl} label="View live" title={project.title} />}
            {project.sourceUrl && <ExternalLink href={project.sourceUrl} label="Source code" title={project.title} />}
          </div>
        )}
      </div>
    </div>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function ProjectsReader() {
  const count = projects.length;
  const { index, previous, direction, next, prev, goTo } = useCarousel(count);
  const reducedMotion = useReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const chapterEls = useRef<(HTMLDivElement | null)[]>([]);
  const refocus = useRef(false);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);

  // Page turn. Every chapter stays mounted; CSS shows only the current one, and the
  // Web Animations API plays the slide on top so a fast series of turns can cancel
  // cleanly mid-way. Runs before paint, so the incoming chapter never flashes in at rest.
  useLayoutEffect(() => {
    if (previous === null) return;
    const incoming = chapterEls.current[index];
    const outgoing = chapterEls.current[previous];

    for (const el of chapterEls.current) el?.getAnimations().forEach((a) => a.cancel());

    if (refocus.current) {
      refocus.current = false;
      incoming?.focus({ preventScroll: true });
    }

    if (window.matchMedia(REDUCED_MOTION).matches) return;

    const timing = { duration: TURN_MS, easing: TURN_EASE };
    incoming?.animate(
      [
        { opacity: 0, transform: `translateX(${TURN_SHIFT * direction}%)` },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      timing,
    );
    // The outgoing chapter is already hidden by CSS; keep it visible while it slides out.
    outgoing?.animate(
      [
        { opacity: 1, transform: 'translateX(0)', visibility: 'visible' },
        { opacity: 0, transform: `translateX(${-TURN_SHIFT * direction}%)`, visibility: 'visible' },
      ],
      timing,
    );
  }, [index, previous, direction]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // If focus is inside the chapter being turned away from, hand it to the new one
    // (the old one becomes inert, which would otherwise drop focus to <body>).
    refocus.current = stageRef.current?.contains(document.activeElement) ?? false;
    e.preventDefault();
    if (e.key === 'ArrowLeft') prev();
    else next();
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0) next();
    else prev();
  };

  const isNear = (i: number) => i === index || i === (index + 1) % count || i === (index - 1 + count) % count;
  const current = projects[index]!;

  return (
    <section
      id="projects"
      className="section reader"
      aria-roledescription="carousel"
      aria-label="Projects"
      onKeyDown={onKeyDown}
    >
      <SectionHeader number="02" title="PROJECTS" id="projects-title">
        <div className="reader__controls">
          <p className="reader__counter" aria-live="polite" aria-atomic="true">
            <span aria-hidden="true">
              CH. {pad(index + 1)} / {pad(count)}
            </span>
            <span className="sr-only">
              Chapter {index + 1} of {count}: {current.title}
            </span>
          </p>
          <button type="button" className="reader__btn" aria-label="Previous project" onClick={prev}>
            <Chevron dir="left" />
          </button>
          <button type="button" className="reader__btn" aria-label="Next project" onClick={next}>
            <Chevron dir="right" />
          </button>
        </div>
      </SectionHeader>

      <div
        ref={stageRef}
        className="reader__stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        {projects.map((project, i) => (
          <Chapter
            key={project.title}
            project={project}
            index={i}
            count={count}
            current={i === index}
            eager={isNear(i)}
            reducedMotion={reducedMotion}
            chapterRef={(el) => {
              chapterEls.current[i] = el;
            }}
          />
        ))}
      </div>

      <nav className="reader__toc" aria-label="All chapters">
        <p className="reader__toc-label" aria-hidden="true">
          All chapters
        </p>
        <ol className="reader__thumbs" style={{ '--cols': Math.min(count, 5) } as CSSProperties}>
          {projects.map((project, i) => {
            const thumb = project.thumb ?? project.image;
            return (
              <li key={project.title}>
                <button
                  type="button"
                  className="thumb"
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => goTo(i)}
                >
                  <span className="thumb__frame" style={{ background: thumb?.backdrop }}>
                    {thumb ? (
                      <img src={thumb.src} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <span className="thumb__placeholder" />
                    )}
                  </span>
                  <span className="thumb__label">
                    <span className="thumb__num">{pad(i + 1)}</span> {project.title}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </section>
  );
}
