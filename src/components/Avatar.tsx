'use client';
import { initials } from '@/core/prefs';

/** Round profile picture, or the person's initials when there is no picture. */
export function Avatar({ src, name, size = 28 }: { src: string; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="avatar ini" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden>
      {initials(name)}
    </span>
  );
}
