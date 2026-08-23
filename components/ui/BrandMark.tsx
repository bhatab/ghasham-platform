import type { SVGProps } from "react";

export function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 19.49 34.03" fill="none" aria-hidden="true" {...props}>
      <path
        fill="currentColor"
        d="M1.56 18.58 0 17.03l2.65-2.66 7.08-7.09 3.07 3.04 6.7 6.7-9.74 9.74-8.2-8.19Zm2.99-1.54 5.22 5.19 5.18-5.22-5.21-5.23-5.19 5.26Z"
      />
      <path fill="currentColor" d="m9.73 27.55 3.25 3.25-3.21 3.23-3.28-3.2 3.24-3.28ZM9.73 0l3.25 3.24-3.21 3.23-3.28-3.2L9.73 0Z" />
    </svg>
  );
}

export function BrandLoader({ className = "size-5" }: { className?: string }) {
  return (
    <span className="inline-grid place-items-center" aria-hidden="true">
      <BrandMark className={`${className} animate-brand-loader`} />
    </span>
  );
}
