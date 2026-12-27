import { getLogoDimensions } from '@/lib/brandLogos';
import { useEffect, useState } from 'react';

const sizeClasses = {
    sm: 'h-5 max-w-[72px]',
    md: 'h-7 max-w-[116px]',
    lg: 'h-8 max-w-[140px]',
};

const chipPaddingClasses = {
    sm: 'px-1.5 py-0.5 rounded',
    md: 'px-2.5 py-1.5 rounded-md',
    lg: 'px-3 py-1.5 rounded-md',
};

export default function BrandLogo({
    src,
    alt,
    fallbackLabel,
    size = 'md',
    width,
    height,
    className = '',
}) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    const imgSize = sizeClasses[size] || sizeClasses.md;
    const chipPadding = chipPaddingClasses[size] || chipPaddingClasses.md;
    const intrinsic = getLogoDimensions(src);
    const resolvedWidth = width ?? intrinsic?.width;
    const resolvedHeight = height ?? intrinsic?.height;

    if (!src || failed) {
        return (
            <span
                className={`inline-flex items-center justify-center border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-semibold tracking-tight text-zinc-600 dark:text-zinc-300 ${chipPadding} ${className}`}
            >
                {fallbackLabel || alt || 'N/A'}
            </span>
        );
    }

    return (
        <span
            className={`inline-flex items-center justify-center bg-white dark:bg-white border border-zinc-200/80 dark:border-zinc-700/60 shrink-0 ${chipPadding} ${className}`}
        >
            <img
                src={src}
                alt={alt || fallbackLabel || 'Logo'}
                width={resolvedWidth}
                height={resolvedHeight}
                loading="lazy"
                decoding="async"
                onError={() => setFailed(true)}
                className={`${imgSize} w-auto object-contain select-none`}
            />
        </span>
    );
}
