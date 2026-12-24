import React from 'react';

/**
 * Reusable SeekAyurveda mortar-and-leaf brand mark.
 * Uses transparent PNG assets generated from the official logo:
 *   - `variant="light"` -> warm ivory & soft gold (for dark forest-green surfaces)
 *   - `variant="dark"`  -> deep forest green & muted gold (for light surfaces)
 *   - `variant="auto"`  -> switches automatically with Tailwind `dark:` class
 */
export default function BrandLogo({ variant = 'auto', className = 'w-6 h-6', alt = 'SeekAyurveda' }) {
  if (variant === 'light') {
    return (
      <img
        src="/logo-light.png"
        alt={alt}
        draggable={false}
        className={`object-contain select-none shrink-0 ${className}`}
      />
    );
  }

  if (variant === 'dark') {
    return (
      <img
        src="/logo-dark.png"
        alt={alt}
        draggable={false}
        className={`object-contain select-none shrink-0 ${className}`}
      />
    );
  }

  return (
    <>
      <img
        src="/logo-dark.png"
        alt={alt}
        draggable={false}
        className={`object-contain select-none shrink-0 dark:hidden ${className}`}
      />
      <img
        src="/logo-light.png"
        alt={alt}
        draggable={false}
        className={`object-contain select-none shrink-0 hidden dark:block ${className}`}
      />
    </>
  );
}
